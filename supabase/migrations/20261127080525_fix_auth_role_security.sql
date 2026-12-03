-- Preserve existing role assignments and RLS policies. Only future signups change.

-- Remove both historical signup triggers before installing one replacement.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_assign_role ON auth.users;

CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Browser clients must not invoke the privileged trigger function directly.
REVOKE EXECUTE ON FUNCTION public.handle_new_user_role()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- Keep role management operator-only, including protection against TRUNCATE.
-- Existing service-role access and all RLS policies remain unchanged.
REVOKE ALL PRIVILEGES ON TABLE public.user_roles
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_roles TO authenticated;

-- Subscriber updates have no supported browser workflow or RLS policy.
REVOKE UPDATE ON TABLE public.subscribers FROM authenticated;

