# Studio owner recovery (no email provider)

Studio uses a custom PostgreSQL username/password account, not Supabase Auth's
email accounts. Email OTP is intentionally disabled until a trusted mail provider
and server-side ownership verification exist. The browser never generates or
validates recovery codes or creates offline administrator sessions.

## Existing project
1. Sign in to the project's Supabase dashboard with the project owner's account.
2. Open SQL Editor. Check the admin username using:
   `select id, username, display_name from public.admin_users;`
3. Reset the specific administrator using the transaction below. Replace the
   placeholders privately with the ID for your account and a bcrypt hash of a
   unique 12+ character password generated locally. Do not put the password or
   hash in Git, chat, or a public file; use a trusted local password hashing tool.
   
   ```sql
   begin;
   update public.admin_users
   set password_hash = '<PRIVATE_BCRYPT_HASH>', updated_at = now()
   where id = '<YOUR_ADMIN_UUID>'::uuid;
   delete from public.admin_sessions where user_id = '<YOUR_ADMIN_UUID>'::uuid;
   commit;
   ```
4. Sign in with that username and new password. Never use a shared default.
5. Review and apply the two 20261225 migrations. The L.O.K migration persists
   the public project record; until then the project catalog merges it into
   the read-only public dataset. The hardening migration replaces known open
   CMS policies with token-validated writes. Verify the project's actual RLS,
   server-side rate limiting and storage policies independently.
   
Existing credentials in historical Git commits must be considered exposed. Rotate
them and revoke old sessions even if login still works. Fresh installs must create
an administrator through the owner dashboard; no repository default is seeded.
