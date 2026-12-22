# Dev Estate backend and security setup

The site uses Supabase for inquiry storage, administrator sign-in, and property/project advertisements. The FAQ chatbot runs entirely in the visitor's browser, uses fixed answers, and does not send or store chat messages.

## Set up the database

1. Create a Supabase project.
2. In its SQL Editor, run `supabase-setup.sql`. If a database was already initialized from an older version of this file, run the updated file again to install the inquiry validation and throttling trigger and restrict anonymous insert permissions.
3. In Supabase Authentication settings, disable public sign-ups. Invite/create `vinodraval975@gmail.com` and use a strong, unique password. This site's admin UI currently uses password sign-in; optional MFA enrollment alone does not enforce MFA for database actions.
4. Add the administrator to the allowlist by running:

   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = lower('vinodraval975@gmail.com')
   on conflict (user_id) do nothing;
   ```

5. Copy the Supabase project URL and public anon/publishable key into `supabase-config.js`:

   ```js
   window.DEV_ESTATE_SUPABASE = {
     url: "https://YOUR_PROJECT_REF.supabase.co",
     anonKey: "YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY",
   };
   ```

   The anon/publishable key is intended to be public; database row-level security is the access boundary. Never add a `service_role` key, database password, or other secret to this static website or GitHub.
6. Push to `main` to publish through the repository's existing GitHub Pages setup. Open `#admin` and sign in. The site needs HTTPS; do not open it as a `file://` URL.

## Access controls and limitations

- Row-level security keeps inquiry records private and allows only allowlisted administrators to read, update, and delete them. Public visitors can only insert inquiries and read published, public advertisements.
- Anonymous inquiry inserts are limited to the required contact fields. The database validates field lengths and email shape, and permits at most five inquiries per normalized phone number per hour. This phone-based limit is a basic anti-abuse control, not a substitute for CAPTCHA or a server-side IP-based rate limiter.
- Only authenticated allowlisted administrators can create, edit, publish, and delete advertisements. Keep new ads **Admin only** and **Draft** until ready to publish.
- The site uses a Content Security Policy, a strict referrer policy, text-only rendering for chat responses and database content, and form length limits. The chatbot is not an AI assistant and does not collect personal information.
- Keep administrator access limited to the allowlisted account and follow Supabase's authentication rate limits. Requiring MFA also needs an MFA challenge flow and an `aal2` check in database policies; do not assume enrolling a factor by itself enforces second-factor access.
- For stronger spam prevention before accepting public traffic, put inquiry submissions behind a Supabase Edge Function with CAPTCHA verification and server-side rate limiting. GitHub Pages is static and cannot keep server secrets private or enforce custom HTTP security headers.

The database is not connected until you create/configure the Supabase project and apply the SQL. After setup, test a visitor inquiry, verify it is visible only after administrator sign-in, and verify a non-admin account cannot manage advertisements.
