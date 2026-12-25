-- PostgREST needs table privileges in addition to RLS. Keep public reads
-- limited to published projects, and all writes limited to verified Studio
-- administrator sessions (not arbitrary Supabase authenticated users).
BEGIN;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_valid_admin_session()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, extensions AS $$
DECLARE v_token text;
BEGIN
  v_token := coalesce(current_setting('request.headers', true), '{}')::jsonb->>'x-studio-token';
  IF v_token IS NULL OR length(v_token) <> 64 OR v_token !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.admin_sessions s
    JOIN public.admin_users u ON u.id = s.user_id
    WHERE s.session_token = v_token AND s.expires_at > now() AND u.role = 'admin'
  );
EXCEPTION WHEN OTHERS THEN RETURN false;
END; $$;
REVOKE ALL ON FUNCTION public.is_valid_admin_session() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_valid_admin_session() TO anon, authenticated;

DROP POLICY IF EXISTS "Admin All Projects" ON public.projects;
DROP POLICY IF EXISTS "Studio Admin Session All projects" ON public.projects;
DROP POLICY IF EXISTS "Studio verified project access" ON public.projects;
CREATE POLICY "Studio verified project access" ON public.projects FOR ALL
  TO anon, authenticated USING ((SELECT public.is_valid_admin_session()))
  WITH CHECK ((SELECT public.is_valid_admin_session()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO anon, authenticated;
COMMIT;
