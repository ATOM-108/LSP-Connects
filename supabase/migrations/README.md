# Prepared Supabase migrations

## `2026-12-19-admin-verification-bookings-realtime.sql`

This migration is **not applied**. It was prepared for the verified project
`ndaigwhiheobhzcabpzt` after read-only inspection found:

- Admin read/update booking policies and complaint/document admin policies already
  exist. The specific missing admin permission is `UPDATE` on
  `public.provider_profiles` for provider verification; the owner policy only
  allows self-updates that leave verification status `pending`.
- `supabase_realtime` currently publishes no tables. The application subscribes to
  `public.bookings`, so that table needs publication membership for push updates.
- RLS remains enabled. The migration adds an admin-only permissive update policy
  and adds only `public.bookings` to Realtime. It does not publish profiles,
  addresses, or provider documents.

**Do not apply without explicit production-change approval.** After approval,
review the SQL in Supabase SQL Editor, apply it to the intended project, and run
the verification queries included at the end. No Supabase connector migration or
SQL write was executed during preparation. A client-side polling fallback is
already implemented, so the booking UI can refresh without the publication.

This migration does not fix Auth email confirmation/redirect configuration, nor
provider profile edits for approved providers. Those are separate policy/Auth
configuration decisions and should be reviewed before changing production.
