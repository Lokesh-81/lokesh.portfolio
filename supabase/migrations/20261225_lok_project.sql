-- Deploy via the project's authorized Supabase SQL editor or migration runner.
-- Idempotent: never overwrite a CMS entry or duplicate an existing project URL.
INSERT INTO public.projects (
  id, number, name, category, tagline, short_description, description,
  what_i_worked_on, technologies, status, live_url, year, accent_color,
  gradient, is_featured, is_published, display_order
)
SELECT
  'lok-password-manager', '09', 'L.O.K — Lock. Organize. Keep.',
  'Cybersecurity · Full-Stack Web Application',
  'Private, secure, cinematic credential management.',
  'A privacy-first password manager with client-side encryption and MFA.',
  'L.O.K is a modern, security-focused password manager designed to securely store, organize, and manage digital credentials. It features client-side encryption, multi-factor authentication, secure account recovery, and session management, wrapped in a minimalist, cinematic interface that prioritizes privacy and user experience.',
  '["Designed client-side encryption and privacy-focused credential workflows","Implemented multi-factor authentication and secure recovery interfaces","Built session-management experiences and intuitive credential organization","Created a minimalist, cinematic, responsive product interface"]'::jsonb,
  '["React","TypeScript","Supabase","Vercel"]'::jsonb,
  'Live', 'https://lok-snowy.vercel.app/', '2026', '#8f88c7',
  'from-indigo-900/40 via-slate-950/20 to-black/60', false, true,
  COALESCE((SELECT max(display_order) FROM public.projects), 0) + 1
WHERE NOT EXISTS (
  SELECT 1 FROM public.projects
  WHERE id = 'lok-password-manager'
     OR lower(rtrim(coalesce(live_url,''), '/')) = 'https://lok-snowy.vercel.app'
     OR lower(name) = lower('L.O.K — Lock. Organize. Keep.')
)
ON CONFLICT (id) DO NOTHING;
