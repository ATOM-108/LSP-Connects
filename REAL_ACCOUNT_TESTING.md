# Real-account testing setup (no production changes made)

## Verified target

- Supabase project: **blazingman108@gmail.com's Project**
- Project ref: `ndaigwhiheobhzcabpzt`
- Project URL: `https://ndaigwhiheobhzcabpzt.supabase.co`
- Region/status: `ap-northeast-1` / `ACTIVE_HEALTHY`
- Live public schema contains 14 tables; RLS is enabled on all of them. The app must
  use a normal authenticated user and the public API key so RLS remains in force.

## Configure local Vite development

1. From the repository root, copy the checked-in example to an ignored local file:
   ```sh
   cp .env.example .env.local
   ```
2. In Supabase Dashboard, select project ref `ndaigwhiheobhzcabpzt`, then open
   **Project Settings → API Keys**. Copy either the `sb_publishable_...` key or the
   legacy anon key. Do not copy a `secret`/`service_role` key.
3. Set that value as `VITE_SUPABASE_ANON_KEY` in `.env.local`. The URL is already
   set in the example. Keep `.env.local` untracked; `.gitignore` excludes it.
4. Run:
   ```sh
   npm install
   npm run dev
   ```
   Vite serves on `http://localhost:3000` (see `vite.config.js`). The browser gets
   the URL and public key only. `npm run build` embeds those public values in the
   static bundle; for runtime-configured hosting, build first and start with
   `SUPABASE_URL` and `SUPABASE_ANON_KEY` set via the hosting environment, then run
   `node server.mjs`.
5. Open the app at the exact origin used for testing. Email confirmation is enabled
   in the observed Auth config, so new accounts may need their confirmation email
   before sign-in. Test with accounts you control; do not use the live-check script
   unless you explicitly approve its account/address/booking writes.

## Auth redirect settings to review (not changed)

Read-only inspection found `site_url=http://localhost:3000` and an empty
`uri_allow_list`. Before testing email-confirmation links, in **Authentication →
URL Configuration**, keep the site URL appropriate to the test and add the exact
origin/path patterns that Supabase should accept (for local Vite, include
`http://localhost:3000/**`; add a separate exact preview/staging origin only if
needed). Do not add a production hostname until it is approved. The app sends the
current browser origin as `emailRedirectTo`.

No Auth configuration, live data, tables, policies, publication, or deployment was
changed while preparing this branch.

## What blocks full cross-account testing right now

1. This sandbox has no real Supabase URL/key environment. The checked-in `.env.example`
   provides the project URL; an authorized user must supply the public API key
   locally or through Arena environment settings. The value is intentionally not
   stored in Git or this report.
2. The project has email confirmation enabled and the redirect allow-list empty.
3. The booking table currently has zero rows and the Realtime publication has zero
   tables. The app has an 8-second refresh fallback; push updates require the
   prepared-but-unapplied migration under `supabase/migrations/`.
4. Admin provider approval/rejection is blocked by the live
   `provider_profiles` UPDATE policy. The migration adds the narrow admin policy,
   but must not be applied without approval. Approved providers' own profile edits
   and availability changes also need a reviewed database-policy decision.

## Safe test sequence after configuration

1. Confirm a customer account and provider account are both confirmed and can sign
   in/out independently; also verify a known admin account separately.
2. In a customer browser, browse live categories/providers, create a booking using
   a provider skill's category and a valid city/address, then verify the row in the
   customer's booking history.
3. In a separate provider browser/session, open that same booking and accept it,
   move it to in-progress and completed.
4. Return to customer session; verify the status arrives via Realtime after the
   approved migration, or via the polling fallback within about eight seconds.
   Confirm completion on the customer side.
5. In admin, verify booking visibility and complaint/document reads. Test approval
   only after the admin policy migration is approved and applied.
6. Do not run `node scripts/live-check.mjs` unless you explicitly approve test
   accounts, a customer address, and a booking row being written to the live DB.
