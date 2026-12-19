# LSP Connect

A Supabase-backed local-services marketplace built with **Vite + Supabase**.
Customer, provider and admin portals share booking records. The core booking,
provider status and customer completion-confirmation flow is implemented; see
[`FUNCTIONAL_COVERAGE.md`](./FUNCTIONAL_COVERAGE.md) for the complete 35-screen
gap review and features that still need implementation.

## Quick start

```bash
npm install
cp .env.example .env.local   # fill in the public Supabase key (see below)
npm run dev                  # http://localhost:3000
npm run build                # static build into dist/
node server.mjs              # serves dist/ and writes runtime config.js
npm test                     # unit tests
npm run test:e2e             # Playwright + npm-distributed Chromium
```

## Environment

| Variable | Local Vite | Runtime server | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` / `SUPABASE_URL` | `.env.local` | hosting environment or `.env` | Project URL |
| `VITE_SUPABASE_ANON_KEY` / `SUPABASE_ANON_KEY` | `.env.local` | hosting environment or `.env` | Public anon/publishable key only; never a service-role key |

`server.mjs` writes `window.__LSP_CONFIG__` into `dist/config.js` at container
start, so credentials come from the hosting environment and are never baked into
the image or the repository. Local `npm run dev` reads the same variables through
`vite.config.js`.

## Supabase connection and existing project

The existing target is project `ndaigwhiheobhzcabpzt` at
`https://ndaigwhiheobhzcabpzt.supabase.co`. Copy `.env.example` to `.env.local`,
then fill `VITE_SUPABASE_ANON_KEY` from **Project Settings → API Keys** using the
public publishable (`sb_publishable_...`) or legacy anon key. Never put a secret or
service-role key in the browser.

Do **not** run `supabase/schema.sql` or the older setup scripts against this target
without a separate schema review: their legacy table shapes/policies differ from the
verified live schema. The 2026-12-19 migration under `supabase/migrations/` is
prepared but intentionally not applied. See [`REAL_ACCOUNT_TESTING.md`](./REAL_ACCOUNT_TESTING.md)
for setup and blockers. Existing Auth requires email confirmation, and Auth URL
configuration currently has an empty redirect allow-list; neither setting has been
changed.

Use an already-authorized administrator account. Do not promote accounts by
running SQL without approval. Public app registration only creates customer and
provider accounts.

## Live verification script (writes data)

`scripts/live-check.mjs` can create/adopt test Auth accounts and write profile,
provider skill, address and booking rows while exercising the complete booking,
completion and customer-confirmation flow. It **has not been run** and must only be
run after explicit approval to write those records in the selected Supabase project.
Use controlled test-account credentials via `DEMO_CUSTOMER_EMAIL`,
`DEMO_PROVIDER_EMAIL`, and `DEMO_PASSWORD`. See
[`REAL_ACCOUNT_TESTING.md`](./REAL_ACCOUNT_TESTING.md) for a safer manual sequence.

## Workflows

**Customer:** register → profile → browse live categories/providers → choose a
category, date, time, address, city and description → create booking → track status,
manage saved addresses, and confirm provider completion.

**Provider:** register → profile/category/skills → view assigned bookings → accept,
reject (with reason), start and complete jobs. Provider services are read from the
shared catalogue; user-managed pricing is not supported by the live schema.

Customer/provider/admin views read the same `bookings` rows. The app subscribes to
Supabase Realtime and polls every eight seconds as a fallback. Realtime push for
bookings remains disabled until the prepared migration is approved and applied.

## Layout

```
index.html          app shell
src/main.mjs        router, session, role guards
src/lib/            supabase client, data layer, auth helpers
src/views/          landing, auth, customer, provider, admin screens
src/styles.css      LSP Connect dark theme (orange accent, Inter, Material icons)
supabase/schema.sql schema and RLS policies
scripts/live-check.mjs  end-to-end database verification
public/screens/     original 35-screen design reference (kept for the report)
```

## Known limitation

`picomatch@4.0.7` (transitive through Vite, build-time only) has an open ReDoS
advisory with no fixed release yet. It is not shipped to the browser bundle.

## SQL demo account script (not executed)

`supabase/demo-accounts.sql` can create or adopt two confirmed demo accounts and
write provider/profile/category-link rows. It is an optional data-writing script,
not required for build or tests. **Do not run it against the existing project unless
you approve creating/adopting those accounts and rows.** Email confirmation remains
enabled; the app will display the confirmation-required flow for ordinary signups.
