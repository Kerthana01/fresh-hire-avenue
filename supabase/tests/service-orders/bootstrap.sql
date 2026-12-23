\set ON_ERROR_STOP on
-- DISPOSABLE LOCAL POSTGRESQL ONLY. Never run against Supabase or an existing DB.
DO $local$
BEGIN
  IF pg_catalog.starts_with(current_database(), 'ca2_service_orders_') IS NOT TRUE
    OR current_setting('cluster_name') IS DISTINCT FROM 'ca2-service-orders-disposable'
    OR inet_server_addr() IS NULL
    OR host(inet_server_addr()) NOT IN ('127.0.0.1','::1') THEN
    RAISE EXCEPTION 'Disposable loopback test cluster required';
  END IF;
END;
$local$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticator NOLOGIN;
GRANT anon, authenticated, service_role TO authenticator;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
CREATE TYPE public.app_role AS ENUM ('admin','user');
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id), role public.app_role NOT NULL);
INSERT INTO auth.users VALUES
  ('10000000-0000-4000-8000-000000000001', now()),
  ('20000000-0000-4000-8000-000000000002', now()),
  ('30000000-0000-4000-8000-000000000003', now());
INSERT INTO public.user_roles(user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000001','admin'),
  ('20000000-0000-4000-8000-000000000002','user'),
  ('30000000-0000-4000-8000-000000000003','user');
