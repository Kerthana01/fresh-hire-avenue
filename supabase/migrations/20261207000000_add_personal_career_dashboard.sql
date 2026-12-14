-- Creation and catalog verification are one atomic statement. Do not apply without approval.
-- PostgreSQL 17+, including MAINTAIN. No existing records, roles or defaults are changed.
DO $dashboard$
DECLARE
  private_names constant text[] := ARRAY['user_profiles', 'saved_jobs', 'job_applications'];
  object_names constant text[] := ARRAY['user_profiles', 'saved_jobs', 'job_applications', 'dashboard_published_jobs'];
  privileges constant text[] := ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'];
  postgres_oid oid;
  service_oid oid;
  auth_oid oid;
  anon_oid oid;
  public_oid oid;
  timestamp_oid oid;
  existing_oids oid[];
  new_oids oid[];
  private_oids oid[];
  view_oid oid;
  object_oid oid;
  object_name text;
  privilege_name text;
  insert_columns text[];
  update_columns text[];
  wanted boolean;
  expression_text text;
  phase integer;
  protected_before jsonb;
  protected_now jsonb;
  expected record;
  ctx record;
  col record;
BEGIN
  IF current_user <> 'postgres' OR pg_catalog.current_setting('server_version_num')::integer < 170000 THEN
    RAISE EXCEPTION 'Expected postgres migration execution on PostgreSQL 17+';
  END IF;
  SELECT oid INTO STRICT postgres_oid FROM pg_catalog.pg_roles WHERE rolname = 'postgres';
  SELECT oid INTO STRICT service_oid FROM pg_catalog.pg_roles WHERE rolname = 'service_role';
  SELECT oid INTO STRICT auth_oid FROM pg_catalog.pg_roles WHERE rolname = 'authenticated';
  SELECT oid INTO STRICT anon_oid FROM pg_catalog.pg_roles WHERE rolname = 'anon';
  SELECT oid INTO STRICT public_oid FROM pg_catalog.pg_namespace WHERE nspname = 'public';
  timestamp_oid := pg_catalog.to_regprocedure('public.set_updated_at()');

  IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c
    WHERE c.relnamespace = public_oid AND c.relname = ANY(object_names)) THEN
    RAISE EXCEPTION 'Dashboard object already exists; separate review required';
  END IF;
  SELECT pg_catalog.array_agg(c.oid ORDER BY c.relname) INTO existing_oids
  FROM pg_catalog.pg_class c WHERE c.relnamespace = public_oid
    AND c.relname IN ('jobs', 'categories', 'subscribers', 'user_roles')
    AND c.relkind = 'r' AND c.relowner = postgres_oid AND c.relrowsecurity;
  IF pg_catalog.cardinality(existing_oids) IS DISTINCT FROM 4 THEN
    RAISE EXCEPTION 'Expected four postgres-owned application tables with RLS';
  END IF;

  -- Match the referenced source schema before adding any objects.
  FOR expected IN SELECT * FROM (VALUES
    ('id', 'pg_catalog.uuid'::regtype, true),
    ('slug', 'pg_catalog.text'::regtype, true),
    ('company_name', 'pg_catalog.text'::regtype, true),
    ('company_logo', 'pg_catalog.text'::regtype, false),
    ('job_title', 'pg_catalog.text'::regtype, true),
    ('location', 'pg_catalog.text'::regtype, false),
    ('experience', 'pg_catalog.text'::regtype, false),
    ('salary', 'pg_catalog.text'::regtype, false),
    ('created_at', 'pg_catalog.timestamptz'::regtype, true),
    ('is_featured', 'pg_catalog.bool'::regtype, true),
    ('is_published', 'pg_catalog.bool'::regtype, true)
  ) AS e(column_name, type_oid, not_null) LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid = 'public.jobs'::regclass AND a.attname = expected.column_name
        AND a.atttypid = expected.type_oid AND a.attnotnull = expected.not_null
        AND a.attnum > 0 AND NOT a.attisdropped) THEN
      RAISE EXCEPTION 'Referenced jobs schema differs from reviewed definitions';
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'auth.users'::regclass AND a.attname = 'id'
      AND a.atttypid = 'pg_catalog.uuid'::regtype AND a.attnotnull AND NOT a.attisdropped) THEN
    RAISE EXCEPTION 'Expected auth.users UUID identifier';
  END IF;
  -- Require the reviewed timestamp-only, security-invoker function; do not replace it.
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_language l ON l.oid = p.prolang
    WHERE p.oid = timestamp_oid AND p.proowner = postgres_oid
      AND p.prorettype = 'pg_catalog.trigger'::regtype AND p.pronargs = 0
      AND p.prokind = 'f' AND NOT p.prosecdef AND l.lanname = 'plpgsql'
      AND p.proconfig = ARRAY['search_path=public']::text[]
      AND pg_catalog.lower(pg_catalog.regexp_replace(p.prosrc, '[[:space:]]', '', 'g'))
        = 'beginnew.updated_at=now();returnnew;end;') THEN
    RAISE EXCEPTION 'Timestamp function differs from reviewed invoker implementation';
  END IF;

  FOR phase IN 1..2 LOOP
    IF phase = 2 THEN
      CREATE TABLE public.user_profiles (
        user_id uuid PRIMARY KEY DEFAULT auth.uid()
          REFERENCES auth.users(id) ON DELETE CASCADE,
        display_name text CHECK (display_name IS NULL OR
          (char_length(display_name) <= 120 AND btrim(display_name) <> '')),
        career_level text CHECK (career_level IN
          ('student', 'fresher', 'internship', 'experienced', 'career_switcher')),
        preferred_roles text CHECK (char_length(preferred_roles) <= 500),
        preferred_locations text CHECK (char_length(preferred_locations) <= 500),
        skills text CHECK (char_length(skills) <= 1000),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.saved_jobs (
        user_id uuid NOT NULL DEFAULT auth.uid()
          REFERENCES auth.users(id) ON DELETE CASCADE,
        job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, job_id)
      );
      CREATE TABLE public.job_applications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL DEFAULT auth.uid()
          REFERENCES auth.users(id) ON DELETE CASCADE,
        job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
        job_title text NOT NULL CHECK
          (char_length(job_title) BETWEEN 1 AND 200 AND btrim(job_title) <> ''),
        company_name text NOT NULL CHECK
          (char_length(company_name) BETWEEN 1 AND 200 AND btrim(company_name) <> ''),
        application_date date CHECK (application_date IS NULL OR isfinite(application_date)),
        status text NOT NULL DEFAULT 'saved' CHECK (status IN
          ('saved', 'applied', 'shortlisted', 'interview_scheduled',
           'offer_received', 'accepted', 'rejected', 'withdrawn')),
        interview_at timestamptz CHECK (interview_at IS NULL OR isfinite(interview_at)),
        notes text CHECK (char_length(notes) <= 4000),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE INDEX dashboard_saved_jobs_user_created_idx
        ON public.saved_jobs (user_id, created_at DESC, job_id);
      CREATE INDEX dashboard_saved_jobs_job_idx ON public.saved_jobs (job_id);
      CREATE INDEX dashboard_applications_user_updated_idx
        ON public.job_applications (user_id, updated_at DESC, id);
      CREATE INDEX dashboard_applications_user_status_idx
        ON public.job_applications (user_id, status);
      CREATE INDEX dashboard_applications_job_idx ON public.job_applications (job_id);
      CREATE TRIGGER user_profiles_updated_at BEFORE UPDATE ON public.user_profiles
        FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
      CREATE TRIGGER job_applications_updated_at BEFORE UPDATE ON public.job_applications
        FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

      ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.saved_jobs ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;

      CREATE POLICY own_select ON public.user_profiles FOR SELECT TO authenticated
        USING (user_id = (SELECT auth.uid()));
      CREATE POLICY own_insert ON public.user_profiles FOR INSERT TO authenticated
        WITH CHECK (user_id = (SELECT auth.uid()));
      CREATE POLICY own_update ON public.user_profiles FOR UPDATE TO authenticated
        USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
      CREATE POLICY own_delete ON public.user_profiles FOR DELETE TO authenticated
        USING (user_id = (SELECT auth.uid()));

      -- Keep owner SELECT/DELETE independent of publication so hidden listings can be removed.
      CREATE POLICY own_select ON public.saved_jobs FOR SELECT TO authenticated
        USING (user_id = (SELECT auth.uid()));
      CREATE POLICY own_insert ON public.saved_jobs FOR INSERT TO authenticated
        WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (
          SELECT 1 FROM public.jobs j WHERE j.id = saved_jobs.job_id AND j.is_published IS TRUE));
      CREATE POLICY own_update ON public.saved_jobs FOR UPDATE TO authenticated
        USING (false) WITH CHECK (false);
      CREATE POLICY own_delete ON public.saved_jobs FOR DELETE TO authenticated
        USING (user_id = (SELECT auth.uid()));

      CREATE POLICY own_select ON public.job_applications FOR SELECT TO authenticated
        USING (user_id = (SELECT auth.uid()));
      CREATE POLICY own_insert ON public.job_applications FOR INSERT TO authenticated
        WITH CHECK (user_id = (SELECT auth.uid()) AND (job_id IS NULL OR EXISTS (
          SELECT 1 FROM public.jobs j WHERE j.id = job_applications.job_id AND j.is_published IS TRUE)));
      -- job_id is not update-granted; existing applications remain editable after unpublishing.
      CREATE POLICY own_update ON public.job_applications FOR UPDATE TO authenticated
        USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
      CREATE POLICY own_delete ON public.job_applications FOR DELETE TO authenticated
        USING (user_id = (SELECT auth.uid()));

      CREATE VIEW public.dashboard_published_jobs
        WITH (security_invoker = true, security_barrier = true) AS
        SELECT id, slug, company_name, company_logo, job_title,
          location, experience, salary, created_at, is_featured
        FROM public.jobs WHERE is_published IS TRUE;

      -- Reset only new-object ACLs; inherited/effective access is checked below.
      REVOKE ALL PRIVILEGES ON TABLE public.user_profiles, public.saved_jobs,
        public.job_applications, public.dashboard_published_jobs
        FROM PUBLIC, anon, authenticated, service_role;
      GRANT SELECT, DELETE ON TABLE public.user_profiles, public.saved_jobs,
        public.job_applications TO authenticated;
      GRANT INSERT (user_id, display_name, career_level, preferred_roles, preferred_locations, skills)
        ON public.user_profiles TO authenticated;
      GRANT UPDATE (display_name, career_level, preferred_roles, preferred_locations, skills)
        ON public.user_profiles TO authenticated;
      GRANT INSERT (user_id, job_id) ON public.saved_jobs TO authenticated;
      GRANT INSERT (id, user_id, job_id, job_title, company_name, application_date, status, interview_at, notes)
        ON public.job_applications TO authenticated;
      GRANT UPDATE (job_title, company_name, application_date, status, interview_at, notes)
        ON public.job_applications TO authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_profiles,
        public.saved_jobs, public.job_applications TO service_role;
      GRANT SELECT ON public.dashboard_published_jobs TO authenticated, service_role;
    END IF;

    -- FK creation adds internal RI triggers to jobs/auth.users. Snapshot only existing
    -- application triggers, avoiding a false positive for those expected catalog additions.
    SELECT COALESCE(pg_catalog.jsonb_agg(s.signature ORDER BY s.signature::text), '[]'::jsonb)
      INTO protected_now FROM (
      SELECT pg_catalog.jsonb_build_array('existing_table', c.oid, c.relowner,
        c.relrowsecurity, c.relforcerowsecurity, c.relacl) AS signature
      FROM pg_catalog.pg_class c WHERE c.oid = ANY(existing_oids)
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('existing_policy', pg_catalog.to_jsonb(p))
      FROM pg_catalog.pg_policy p WHERE p.polrelid = ANY(existing_oids)
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('existing_column_acl', a.attrelid, a.attnum, a.attacl)
      FROM pg_catalog.pg_attribute a WHERE a.attrelid = ANY(existing_oids)
        AND a.attnum > 0 AND NOT a.attisdropped AND a.attacl IS NOT NULL
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('existing_trigger', pg_catalog.to_jsonb(t))
      FROM pg_catalog.pg_trigger t WHERE NOT t.tgisinternal
        AND (t.tgrelid = ANY(existing_oids) OR t.tgrelid = 'auth.users'::regclass)
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('timestamp_function', pg_catalog.to_jsonb(p))
      FROM pg_catalog.pg_proc p WHERE p.oid = timestamp_oid
      UNION ALL
      SELECT pg_catalog.jsonb_build_array('postgres_default', pg_catalog.to_jsonb(d))
      FROM pg_catalog.pg_default_acl d WHERE d.defaclrole = postgres_oid
        AND d.defaclnamespace IN (0, public_oid) AND d.defaclobjtype = 'r'
    ) s;
    IF phase = 1 THEN protected_before := protected_now;
    ELSIF protected_now IS DISTINCT FROM protected_before THEN
      RAISE EXCEPTION 'Existing grants, policies, triggers, function or defaults changed';
    END IF;
  END LOOP;

  SELECT pg_catalog.array_agg(c.oid ORDER BY c.relname) INTO private_oids
  FROM pg_catalog.pg_class c WHERE c.relnamespace = public_oid
    AND c.relname = ANY(private_names) AND c.relkind = 'r'
    AND c.relowner = postgres_oid AND c.relrowsecurity;
  SELECT pg_catalog.array_agg(c.oid ORDER BY c.relname) INTO new_oids
  FROM pg_catalog.pg_class c WHERE c.relnamespace = public_oid
    AND c.relname = ANY(object_names) AND c.relowner = postgres_oid;
  view_oid := pg_catalog.to_regclass('public.dashboard_published_jobs');
  IF pg_catalog.cardinality(private_oids) IS DISTINCT FROM 3
    OR pg_catalog.cardinality(new_oids) IS DISTINCT FROM 4
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c WHERE c.oid = view_oid AND c.relkind = 'v'
      AND c.reloptions @> ARRAY['security_invoker=true', 'security_barrier=true']::text[])
  THEN RAISE EXCEPTION 'Expected dashboard objects, ownership, RLS or view security missing'; END IF;
  IF (SELECT pg_catalog.array_agg(a.attname::text ORDER BY a.attnum)
    FROM pg_catalog.pg_attribute a WHERE a.attrelid = view_oid AND a.attnum > 0 AND NOT a.attisdropped)
    IS DISTINCT FROM ARRAY['id', 'slug', 'company_name', 'company_logo', 'job_title',
      'location', 'experience', 'salary', 'created_at', 'is_featured']::text[]
    OR pg_catalog.pg_get_viewdef(view_oid, true) NOT LIKE '%is_published IS TRUE%'
  THEN RAISE EXCEPTION 'Published job projection differs from reviewed definition'; END IF;

  -- Four policies per table, restricted to authenticated; no permissive administrator policy.
  IF (SELECT count(*) FROM pg_catalog.pg_policy p WHERE p.polrelid = ANY(private_oids)) <> 12 THEN
    RAISE EXCEPTION 'Unexpected dashboard policy count';
  END IF;
  FOREACH object_name IN ARRAY private_names LOOP
    object_oid := pg_catalog.to_regclass(pg_catalog.format('public.%I', object_name));
    FOR expected IN SELECT * FROM (VALUES
      ('own_select', 'r', true, false), ('own_insert', 'a', false, true),
      ('own_update', 'w', true, true), ('own_delete', 'd', true, false)
    ) AS e(policy_name, command, has_using, has_check) LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy p
        WHERE p.polrelid = object_oid AND p.polname = expected.policy_name
          AND p.polcmd::text = expected.command AND p.polroles = ARRAY[auth_oid]::oid[]
          AND p.polpermissive AND (p.polqual IS NOT NULL) = expected.has_using
          AND (p.polwithcheck IS NOT NULL) = expected.has_check) THEN
        RAISE EXCEPTION 'Required ownership policy missing or unexpected policy scope';
      END IF;
      -- Only normalize the atomic ownership comparison, never an AND/OR expression.
      IF expected.has_using AND NOT (object_name = 'saved_jobs' AND expected.command = 'w') THEN
        SELECT pg_catalog.lower(pg_catalog.regexp_replace(
          pg_catalog.pg_get_expr(p.polqual, p.polrelid), '[[:space:]()]', '', 'g'))
          INTO expression_text FROM pg_catalog.pg_policy p
          WHERE p.polrelid = object_oid AND p.polname = expected.policy_name;
        IF expression_text IS NULL OR expression_text NOT IN
          ('user_id=selectauth.uidasuid', 'user_id=selectauth.uid') THEN
          RAISE EXCEPTION 'Unexpected ownership USING expression';
        END IF;
      END IF;
      IF (expected.command = 'w' AND object_name <> 'saved_jobs')
        OR (expected.command = 'a' AND object_name = 'user_profiles') THEN
        SELECT pg_catalog.lower(pg_catalog.regexp_replace(
          pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), '[[:space:]()]', '', 'g'))
          INTO expression_text FROM pg_catalog.pg_policy p
          WHERE p.polrelid = object_oid AND p.polname = expected.policy_name;
        IF expression_text IS NULL OR expression_text NOT IN
          ('user_id=selectauth.uidasuid', 'user_id=selectauth.uid') THEN
          RAISE EXCEPTION 'Unexpected ownership WITH CHECK expression';
        END IF;
      END IF;
    END LOOP;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy p
    WHERE p.polrelid = 'public.saved_jobs'::regclass AND p.polname = 'own_update'
      AND pg_catalog.pg_get_expr(p.polqual, p.polrelid) = 'false'
      AND pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid) = 'false') THEN
    RAISE EXCEPTION 'Saved jobs must remain immutable';
  END IF;
  IF (SELECT count(*) FROM pg_catalog.pg_trigger t WHERE t.tgrelid = ANY(private_oids)
    AND NOT t.tgisinternal) <> 2 THEN
    RAISE EXCEPTION 'Unexpected dashboard trigger count';
  END IF;
  FOR expected IN SELECT * FROM (VALUES
    ('user_profiles', 'user_profiles_updated_at'),
    ('job_applications', 'job_applications_updated_at')
  ) AS e(table_name, trigger_name) LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t
      WHERE t.tgrelid = pg_catalog.to_regclass(pg_catalog.format('public.%I', expected.table_name))
        AND t.tgname = expected.trigger_name AND NOT t.tgisinternal
        AND t.tgfoid = timestamp_oid AND t.tgtype = 19 AND t.tgenabled = 'O'
        AND t.tgnargs = 0 AND t.tgqual IS NULL AND t.tgattr = ''::pg_catalog.int2vector) THEN
      RAISE EXCEPTION 'Unexpected dashboard timestamp trigger';
    END IF;
  END LOOP;

  -- Reject direct grants to PUBLIC or any role beyond the owner and approved roles.
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) a
    WHERE c.oid = ANY(new_oids) AND (a.grantee NOT IN (postgres_oid, auth_oid, service_oid)
      OR (a.grantee <> postgres_oid AND a.is_grantable))) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute c
    CROSS JOIN LATERAL pg_catalog.aclexplode(c.attacl) a
    WHERE c.attrelid = ANY(new_oids) AND c.attnum > 0 AND NOT c.attisdropped
      AND (a.grantee NOT IN (postgres_oid, auth_oid, service_oid)
        OR (a.grantee <> postgres_oid AND a.is_grantable))
  ) THEN RAISE EXCEPTION 'Unexpected dashboard ACL grantee or grant option'; END IF;

  -- Inspect automatic inheritance and every SET ROLE context. ADMIN OPTION is
  -- independent of both: reject such memberships even when neither is enabled.
  FOR ctx IN
    SELECT actor.oid AS actor_oid, actor.rolname AS actor_name,
      reachable.oid AS context_oid, reachable.rolname AS context_name,
      actor.oid = reachable.oid AS self_context, reachable.rolsuper,
      reachable.rolbypassrls, reachable.rolcreaterole, reachable.rolcreatedb,
      reachable.rolreplication, reachable.rolcanlogin
    FROM pg_catalog.pg_roles actor CROSS JOIN pg_catalog.pg_roles reachable
    WHERE actor.oid IN (anon_oid, auth_oid, service_oid) AND (
      actor.oid = reachable.oid OR (actor.oid <> service_oid AND (
        pg_catalog.pg_has_role(actor.oid, reachable.oid, 'USAGE')
        OR pg_catalog.pg_has_role(actor.oid, reachable.oid, 'SET'))))
  LOOP
    IF ctx.actor_oid <> service_oid AND (
      ctx.rolsuper OR ctx.rolbypassrls OR ctx.rolcreaterole OR ctx.rolcreatedb OR ctx.rolreplication
      OR (ctx.self_context AND ctx.rolcanlogin)
      OR (NOT ctx.self_context AND (ctx.context_name IN
        ('postgres', 'service_role', 'supabase_admin', 'authenticator', 'anon', 'authenticated')
        OR ctx.context_name ~ '^pg_'))
      OR EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m
        WHERE m.member = ctx.context_oid AND m.admin_option)
    ) THEN RAISE EXCEPTION 'Unexpected privileged API role context'; END IF;
    IF ctx.self_context AND ctx.actor_oid IN (auth_oid, service_oid) AND (
      NOT pg_catalog.has_schema_privilege(ctx.context_oid, public_oid, 'USAGE')
      OR NOT pg_catalog.has_table_privilege(ctx.context_oid, 'public.jobs'::regclass, 'SELECT')
      OR NOT pg_catalog.has_function_privilege(ctx.context_oid, 'auth.uid()'::regprocedure, 'EXECUTE')
    ) THEN RAISE EXCEPTION 'Required underlying dashboard dependency access missing'; END IF;

    FOREACH object_name IN ARRAY object_names LOOP
      object_oid := pg_catalog.to_regclass(pg_catalog.format('public.%I', object_name));
      insert_columns := CASE object_name
        WHEN 'user_profiles' THEN ARRAY['user_id', 'display_name', 'career_level', 'preferred_roles', 'preferred_locations', 'skills']
        WHEN 'saved_jobs' THEN ARRAY['user_id', 'job_id']
        WHEN 'job_applications' THEN ARRAY['id', 'user_id', 'job_id', 'job_title', 'company_name', 'application_date', 'status', 'interview_at', 'notes']
        ELSE ARRAY[]::text[] END;
      update_columns := CASE object_name
        WHEN 'user_profiles' THEN ARRAY['display_name', 'career_level', 'preferred_roles', 'preferred_locations', 'skills']
        WHEN 'job_applications' THEN ARRAY['job_title', 'company_name', 'application_date', 'status', 'interview_at', 'notes']
        ELSE ARRAY[]::text[] END;
      FOREACH privilege_name IN ARRAY privileges LOOP
        wanted := ctx.actor_oid <> anon_oid AND (
          privilege_name = 'SELECT' OR (object_name <> 'dashboard_published_jobs' AND (
            privilege_name = 'DELETE' OR (ctx.actor_oid = service_oid AND privilege_name IN ('INSERT', 'UPDATE')))));
        IF (ctx.self_context AND pg_catalog.has_table_privilege(ctx.context_oid, object_oid, privilege_name) IS DISTINCT FROM wanted)
          OR (NOT wanted AND pg_catalog.has_table_privilege(ctx.context_oid, object_oid, privilege_name))
          OR pg_catalog.has_table_privilege(ctx.context_oid, object_oid, privilege_name || ' WITH GRANT OPTION') THEN
          RAISE EXCEPTION 'Unexpected effective dashboard table privilege';
        END IF;
      END LOOP;
      FOR col IN SELECT a.attnum, a.attname FROM pg_catalog.pg_attribute a
        WHERE a.attrelid = object_oid AND a.attnum > 0 AND NOT a.attisdropped
      LOOP
        FOREACH privilege_name IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'REFERENCES'] LOOP
          wanted := ctx.actor_oid <> anon_oid AND (
            privilege_name = 'SELECT' OR (object_name <> 'dashboard_published_jobs' AND (
              (ctx.actor_oid = service_oid AND privilege_name IN ('INSERT', 'UPDATE'))
              OR (privilege_name = 'INSERT' AND col.attname = ANY(insert_columns))
              OR (privilege_name = 'UPDATE' AND col.attname = ANY(update_columns)))));
          IF (ctx.self_context AND pg_catalog.has_column_privilege(ctx.context_oid, object_oid, col.attnum, privilege_name) IS DISTINCT FROM wanted)
            OR (NOT wanted AND pg_catalog.has_column_privilege(ctx.context_oid, object_oid, col.attnum, privilege_name))
            OR pg_catalog.has_column_privilege(ctx.context_oid, object_oid, col.attnum, privilege_name || ' WITH GRANT OPTION') THEN
            RAISE EXCEPTION 'Unexpected effective dashboard column privilege';
          END IF;
        END LOOP;
      END LOOP;
    END LOOP;
  END LOOP;
END;
$dashboard$;
