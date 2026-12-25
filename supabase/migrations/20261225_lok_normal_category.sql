-- Correct only the old L.O.K project category; preserve other CMS fields.
UPDATE public.projects
SET category = 'Full Stack Applications',
    updated_at = now()
WHERE (id = 'lok-password-manager'
       OR lower(rtrim(coalesce(live_url,''), '/')) = 'https://lok-snowy.vercel.app')
  AND category = 'Cybersecurity · Full-Stack Web Application';
