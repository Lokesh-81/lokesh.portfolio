-- Review and run from the authorized Supabase project SQL editor only.
-- Requires the existing admin_users/admin_sessions schema and pgcrypto.
BEGIN;

-- The old browser-generated OTP did not prove email ownership. Disable any
-- legacy email-only reset RPC and leave recovery to the verified project owner.
DO $$
BEGIN
  IF to_regprocedure('public.studio_admin_reset_password(text,text,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.studio_admin_reset_password(text,text,text) FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_valid_admin_session()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE v_token text;
BEGIN
  v_token := coalesce(current_setting('request.headers', true), '{}')::jsonb->>'x-studio-token';
  RETURN EXISTS (
    SELECT 1 FROM public.admin_sessions s
    JOIN public.admin_users u ON u.id = s.user_id
    WHERE s.session_token = v_token AND s.expires_at > now() AND u.role = 'admin'
  );
EXCEPTION WHEN OTHERS THEN
  RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION public.is_valid_admin_session() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_valid_admin_session() TO anon, authenticated;

-- Replace only the known overly broad CMS policies from schema.sql and the old
-- auth migration. Preserve the public SELECT/visitor contact INSERT policies.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('profiles','hero_settings','about_settings','experiences','educations','projects','skills','certifications','skill_badges','achievements','languages','social_links','contact_messages','media','resumes','site_settings','testimonials','contact_settings')
      AND (policyname LIKE 'Admin All %' OR policyname LIKE 'Studio Admin Session All %')
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public'
    AND tablename IN ('profiles','hero_settings','about_settings','experiences','educations','projects','skills','certifications','skill_badges','achievements','languages','social_links','contact_messages','media','resumes','site_settings','testimonials','contact_settings')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (public.is_valid_admin_session()) WITH CHECK (public.is_valid_admin_session())', 'Studio Admin Session All ' || r.tablename, r.tablename);
  END LOOP;
END $$;

-- Password changes require proof of the current password, not a browser hash.
DROP FUNCTION IF EXISTS public.studio_admin_change_password(text,text,text);
CREATE FUNCTION public.studio_admin_change_password(p_session_token text, p_new_password text, p_current_password text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_user public.admin_users%ROWTYPE;
BEGIN
  SELECT u.* INTO v_user FROM public.admin_users u JOIN public.admin_sessions s ON s.user_id=u.id
  WHERE s.session_token=p_session_token AND s.expires_at>now() AND u.role='admin';
  IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'error','Unauthorized or expired session'); END IF;
  IF coalesce(p_current_password,'')='' OR v_user.password_hash IS DISTINCT FROM crypt(p_current_password,v_user.password_hash) THEN
    RETURN jsonb_build_object('success',false,'error','Current password is incorrect');
  END IF;
  IF coalesce(length(p_new_password),0)<12 THEN RETURN jsonb_build_object('success',false,'error','Use at least 12 characters'); END IF;
  UPDATE public.admin_users SET password_hash=crypt(p_new_password,gen_salt('bf',12)),updated_at=now() WHERE id=v_user.id;
  DELETE FROM public.admin_sessions WHERE user_id=v_user.id AND session_token<>p_session_token;
  RETURN jsonb_build_object('success',true,'message','Password updated successfully');
END;
$$;
REVOKE ALL ON FUNCTION public.studio_admin_change_password(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.studio_admin_change_password(text,text,text) TO anon, authenticated;
COMMIT;
