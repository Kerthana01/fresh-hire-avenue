-- One atomic statement: compatible with the migration runner's transaction.
-- Catalog-only verification; no application records or role memberships change.
DO $harden$
DECLARE
  table_names constant text[] := ARRAY['jobs', 'categories', 'subscribers', 'user_roles'];
  privileges text[] := ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
  version_num integer := pg_catalog.current_setting('server_version_num')::integer;
  postgres_oid oid;
  service_oid oid;
  public_oid oid;
  api_oids oid[];
  table_oids oid[];
  protected_before jsonb;
  protected_now jsonb;
  phase integer;
  ctx record;
  table_name text;
  table_oid oid;
  privilege_name text;
  allowed text[];
  wanted boolean;
BEGIN
  SELECT oid INTO STRICT postgres_oid FROM pg_catalog.pg_roles WHERE rolname = 'postgres';
  SELECT oid INTO STRICT service_oid FROM pg_catalog.pg_roles WHERE rolname = 'service_role';
  SELECT oid INTO STRICT public_oid FROM pg_catalog.pg_namespace WHERE nspname = 'public';
  SELECT pg_catalog.array_agg(oid ORDER BY rolname) INTO api_oids
  FROM pg_catalog.pg_roles WHERE rolname IN ('anon', 'authenticated');
  IF pg_catalog.cardinality(api_oids) IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'Required API roles are missing';
  END IF;
  IF version_num >= 170000 THEN
    privileges := pg_catalog.array_append(privileges, 'MAINTAIN');
  END IF;

  SELECT pg_catalog.array_agg(c.oid ORDER BY c.relname) INTO table_oids
  FROM pg_catalog.pg_class c
  WHERE c.relnamespace = public_oid AND c.relname = ANY(table_names)
    AND c.relkind IN ('r', 'p') AND c.relowner = postgres_oid AND c.relrowsecurity;
  IF pg_catalog.cardinality(table_oids) IS DISTINCT FROM 4 THEN
    RAISE EXCEPTION 'Expected four postgres-owned application tables with RLS enabled';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = ANY(table_oids) AND a.attnum > 0 AND NOT a.attisdropped
      AND pg_catalog.cardinality(a.attacl) > 0
  ) THEN
    RAISE EXCEPTION 'Unexpected explicit column ACLs require separate review';
  END IF;

  -- Compute the same protected signature before and after the ACL correction.
  -- A missing schema-local default ACL means no added grants; global defaults
  -- are separate. This also handles removal of the last schema-local ACL entry.
  FOR phase IN 1..2 LOOP
    IF phase = 2 THEN
      REVOKE ALL PRIVILEGES ON TABLE
        public.jobs, public.categories, public.subscribers, public.user_roles
        FROM PUBLIC, anon, authenticated;
      GRANT SELECT ON TABLE public.jobs, public.categories TO anon;
      GRANT INSERT ON TABLE public.subscribers TO anon;
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.jobs, public.categories
        TO authenticated;
      GRANT SELECT, INSERT, DELETE ON TABLE public.subscribers TO authenticated;
      GRANT SELECT ON TABLE public.user_roles TO authenticated;
      ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
        REVOKE ALL PRIVILEGES ON TABLES FROM PUBLIC, anon, authenticated;
    END IF;

    SELECT COALESCE(pg_catalog.jsonb_agg(s.signature ORDER BY s.signature::text), '[]'::jsonb)
    INTO protected_now
    FROM (
      SELECT pg_catalog.jsonb_build_array('table_acl', c.oid, a.grantor, a.grantee,
        a.privilege_type, a.is_grantable) AS signature
      FROM pg_catalog.pg_class c
      CROSS JOIN LATERAL pg_catalog.aclexplode(
        COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) a
      WHERE c.oid = ANY(table_oids) AND a.grantee <> 0 AND a.grantee <> ALL(api_oids)
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('service_effective', c.oid, p.privilege,
        pg_catalog.has_table_privilege(service_oid, c.oid, p.privilege),
        pg_catalog.has_table_privilege(service_oid, c.oid, p.privilege || ' WITH GRANT OPTION'))
      FROM pg_catalog.pg_class c CROSS JOIN pg_catalog.unnest(privileges) AS p(privilege)
      WHERE c.oid = ANY(table_oids)
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('other_default_acl', pg_catalog.to_jsonb(d))
      FROM pg_catalog.pg_default_acl d
      WHERE NOT (d.defaclrole = postgres_oid AND d.defaclnamespace = public_oid
        AND d.defaclobjtype = 'r')
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('protected_target_default', a.grantor, a.grantee,
        a.privilege_type, a.is_grantable)
      FROM pg_catalog.aclexplode(COALESCE((
        SELECT d.defaclacl FROM pg_catalog.pg_default_acl d
        WHERE d.defaclrole = postgres_oid AND d.defaclnamespace = public_oid
          AND d.defaclobjtype = 'r'
      ), '{}'::pg_catalog.aclitem[])) a
      WHERE a.grantee <> 0 AND a.grantee <> ALL(api_oids)
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('table_state', c.oid, c.relowner,
        c.relrowsecurity, c.relforcerowsecurity)
      FROM pg_catalog.pg_class c WHERE c.oid = ANY(table_oids)
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('policy', pg_catalog.to_jsonb(p))
      FROM pg_catalog.pg_policy p WHERE p.polrelid = ANY(table_oids)
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('trigger', pg_catalog.to_jsonb(t))
      FROM pg_catalog.pg_trigger t
      WHERE t.tgrelid = ANY(table_oids) OR t.tgrelid = 'auth.users'::regclass
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('function', pg_catalog.to_jsonb(p))
      FROM pg_catalog.pg_proc p
      WHERE p.oid IN (
        'public.handle_new_user_role()'::regprocedure,
        'public.set_updated_at()'::regprocedure,
        'public.has_role(uuid,public.app_role)'::regprocedure
      )
    ) s;
    IF phase = 1 THEN
      protected_before := protected_now;
    ELSIF protected_now IS DISTINCT FROM protected_before THEN
      RAISE EXCEPTION 'Protected grants, defaults, policies, triggers or functions changed';
    END IF;
  END LOOP;

  -- Check the API role itself and every role whose privileges it can inherit
  -- or obtain with SET ROLE. Authenticator's normal reverse memberships remain untouched.
  FOR ctx IN
    SELECT actor.rolname AS actor_name, actor.oid AS actor_oid,
      reachable.oid AS context_oid, reachable.rolname AS context_name,
      reachable.oid = actor.oid AS self_context,
      reachable.rolsuper, reachable.rolbypassrls, reachable.rolcreaterole,
      reachable.rolcreatedb, reachable.rolreplication, reachable.rolcanlogin
    FROM pg_catalog.pg_roles actor CROSS JOIN pg_catalog.pg_roles reachable
    WHERE actor.oid = ANY(api_oids) AND (
      reachable.oid = actor.oid
      OR pg_catalog.pg_has_role(actor.oid, reachable.oid, 'USAGE')
      OR CASE WHEN version_num >= 160000
        THEN pg_catalog.pg_has_role(actor.oid, reachable.oid, 'SET')
        ELSE pg_catalog.pg_has_role(actor.oid, reachable.oid, 'MEMBER') END
    )
  LOOP
    -- ADMIN OPTION is independent of inheritance and SET ROLE permission.
    -- Check every membership held by this context, even when both are disabled.
    IF EXISTS (
      SELECT 1 FROM pg_catalog.pg_auth_members m
      WHERE m.member = ctx.context_oid AND m.admin_option
    ) THEN
      RAISE EXCEPTION 'Unexpected role ADMIN OPTION for API role % via %',
        ctx.actor_name, ctx.context_name;
    END IF;

    IF ctx.rolsuper OR ctx.rolbypassrls OR ctx.rolcreaterole OR ctx.rolcreatedb OR ctx.rolreplication
      OR (ctx.self_context AND ctx.rolcanlogin)
      OR (NOT ctx.self_context AND (
        ctx.context_name IN ('postgres', 'service_role', 'supabase_admin', 'authenticator', 'anon', 'authenticated')
        OR ctx.context_name ~ '^pg_'
      ))
    THEN
      RAISE EXCEPTION 'Unexpected privileged role access for API role %', ctx.actor_name;
    END IF;

    FOREACH table_name IN ARRAY table_names LOOP
      table_oid := pg_catalog.to_regclass(pg_catalog.format('public.%I', table_name));
      allowed := CASE
        WHEN ctx.actor_name = 'anon' AND table_name IN ('jobs', 'categories') THEN ARRAY['SELECT']
        WHEN ctx.actor_name = 'anon' AND table_name = 'subscribers' THEN ARRAY['INSERT']
        WHEN ctx.actor_name = 'anon' THEN ARRAY[]::text[]
        WHEN table_name IN ('jobs', 'categories') THEN ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']
        WHEN table_name = 'subscribers' THEN ARRAY['SELECT', 'INSERT', 'DELETE']
        ELSE ARRAY['SELECT']
      END;
      FOREACH privilege_name IN ARRAY privileges LOOP
        wanted := privilege_name = ANY(allowed);
        IF (ctx.self_context AND pg_catalog.has_table_privilege(
              ctx.context_oid, table_oid, privilege_name) IS DISTINCT FROM wanted)
          OR (NOT wanted AND pg_catalog.has_table_privilege(ctx.context_oid, table_oid, privilege_name))
          OR pg_catalog.has_table_privilege(ctx.context_oid, table_oid, privilege_name || ' WITH GRANT OPTION')
        THEN
          RAISE EXCEPTION 'Unexpected effective privilege: % via %, %.%',
            ctx.actor_name, ctx.context_name, table_name, privilege_name;
        END IF;
        IF privilege_name IN ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES') AND EXISTS (
          SELECT 1 FROM pg_catalog.pg_attribute a
          WHERE a.attrelid = table_oid AND a.attnum > 0 AND NOT a.attisdropped AND (
            (NOT wanted AND pg_catalog.has_column_privilege(
              ctx.context_oid, table_oid, a.attnum, privilege_name))
            OR pg_catalog.has_column_privilege(
              ctx.context_oid, table_oid, a.attnum, privilege_name || ' WITH GRANT OPTION')
          )
        ) THEN
          RAISE EXCEPTION 'Unexpected column privilege: % via %, %.%',
            ctx.actor_name, ctx.context_name, table_name, privilege_name;
        END IF;
      END LOOP;
    END LOOP;

    -- Global grants cannot be canceled by a schema-specific default REVOKE.
    -- Also reject future grants to any reachable parent role, not only direct grants.
    IF EXISTS (
      SELECT 1 FROM pg_catalog.pg_default_acl d
      CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) a
      WHERE d.defaclrole = postgres_oid AND d.defaclobjtype = 'r'
        AND d.defaclnamespace IN (0, public_oid)
        AND (a.grantee = 0 OR a.grantee = ctx.context_oid)
    ) THEN
      RAISE EXCEPTION 'Unexpected postgres table defaults accessible to API role %', ctx.actor_name;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    CROSS JOIN LATERAL pg_catalog.aclexplode(c.relacl) a
    WHERE c.oid = ANY(table_oids) AND a.grantee = 0
  ) THEN
    RAISE EXCEPTION 'Unexpected PUBLIC application-table grant';
  END IF;
END;
$harden$;
