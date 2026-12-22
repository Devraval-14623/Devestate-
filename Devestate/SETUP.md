# Dev Estate backend setup

The site uses Supabase for inquiry storage, admin sign-in, and property/project records. The browser uses only the Supabase project URL and public anon/publishable key; never put a `service_role` key in this website.

1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase-setup.sql`.
3. In Supabase Authentication settings, turn off public sign-ups. Invite/create `vinodraval975@gmail.com`, then run this in the SQL Editor:

   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = lower('vinodraval975@gmail.com')
   on conflict (user_id) do nothing;
   ```

4. Copy the project URL and anon/publishable key from the Supabase project API settings into `supabase-config.js`:

   ```js
   window.DEV_ESTATE_SUPABASE = {
     url: "https://YOUR_PROJECT_REF.supabase.co",
     anonKey: "YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY",
   };
   ```

5. Push to `main` to publish the website through the repository's existing GitHub Pages setup. The root page redirects visitors to `Devestate/`. Open `#admin` and sign in. The website must not be opened as a `file://` URL for Supabase requests.

Projects and properties start as drafts and admin-only. To display one publicly, select **Published** and **Public** when creating it. Row-level security also prevents unauthenticated visitors from reading admin-only records or inquiries.
