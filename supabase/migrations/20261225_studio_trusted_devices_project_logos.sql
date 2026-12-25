-- Existing authenticated devices continue without a password prompt.
-- Trusted devices have a rolling 90-day expiry; sign out/revocation still works.
BEGIN;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS logo_url text;
UPDATE public.admin_sessions s
SET remember_me = true, expires_at = greatest(s.expires_at, now() + interval '90 days')
FROM public.admin_users u
WHERE u.id = s.user_id AND u.role = 'admin' AND s.expires_at > now();

CREATE OR REPLACE FUNCTION public.studio_admin_login(
  p_username text, p_password text, p_remember_me boolean DEFAULT true
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, extensions AS $$
DECLARE
  v_user public.admin_users%ROWTYPE;
  v_token text;
  v_expires timestamptz;
  v_remember boolean := coalesce(p_remember_me, true);
BEGIN
  SELECT * INTO v_user FROM public.admin_users
  WHERE lower(username) = lower(trim(p_username)) AND role = 'admin';
  IF NOT FOUND OR p_password IS NULL OR
     v_user.password_hash IS DISTINCT FROM extensions.crypt(p_password, v_user.password_hash) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid username or password');
  END IF;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires := now() + CASE WHEN v_remember THEN interval '90 days' ELSE interval '1 day' END;
  INSERT INTO public.admin_sessions(user_id, session_token, remember_me, expires_at)
    VALUES(v_user.id, v_token, v_remember, v_expires);
  RETURN jsonb_build_object('success', true, 'session_token', v_token, 'expires_at', v_expires, 'remember_me', v_remember,
    'user', jsonb_build_object('id', v_user.id, 'username', v_user.username, 'display_name', v_user.display_name, 'role', v_user.role));
END; $$;

CREATE OR REPLACE FUNCTION public.studio_admin_verify_session(p_session_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, extensions AS $$
DECLARE v_session record;
BEGIN
  IF p_session_token IS NULL OR length(p_session_token) <> 64 OR p_session_token !~ '^[0-9a-f]{64}$' THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Invalid session');
  END IF;
  SELECT s.id, s.user_id, s.expires_at, s.remember_me, u.username, u.display_name, u.role
    INTO v_session FROM public.admin_sessions s JOIN public.admin_users u ON s.user_id = u.id
    WHERE s.session_token = p_session_token AND s.expires_at > now() AND u.role = 'admin'
    FOR UPDATE OF s;
  IF NOT FOUND THEN RETURN jsonb_build_object('valid', false, 'error', 'Session expired or invalid'); END IF;
  IF v_session.remember_me AND v_session.expires_at < now() + interval '89 days' THEN
    UPDATE public.admin_sessions SET expires_at = now() + interval '90 days'
    WHERE id = v_session.id RETURNING expires_at INTO v_session.expires_at;
  END IF;
  RETURN jsonb_build_object('valid', true, 'expires_at', v_session.expires_at, 'remember_me', v_session.remember_me,
    'user', jsonb_build_object('id', v_session.user_id, 'username', v_session.username, 'display_name', v_session.display_name, 'role', v_session.role));
END; $$;
REVOKE ALL ON FUNCTION public.studio_admin_login(text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.studio_admin_login(text,text,boolean) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.studio_admin_verify_session(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.studio_admin_verify_session(text) TO anon, authenticated;

COMMIT;
