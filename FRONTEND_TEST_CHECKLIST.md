# Frontend / real-account test status

The static files under `public/screens/` are design references. Playwright checks
all 35 reference assets for loading and selected static form/navigation affordances;
those checks do not prove that the screens are connected to the real app.
`tests/app.spec.js` covers the SPA shell, role-specific login screens, provider route
guarding, and pre-submit validation using empty mocked REST reads (no demo accounts
or production writes).

## Local checks

- [x] `npm run build`
- [x] `npm test` (unit tests)
- [x] `npm run test:e2e` (Playwright against npm-distributed Chromium)
- [ ] Customer/provider/admin real-account login/logout and session persistence
- [ ] Real customer → provider → customer booking/status/completion-confirmation flow
- [ ] Verify separate sessions see updates through Realtime/polling
- [ ] Admin provider approval after the prepared DB migration is approved/applied
- [ ] Responsive visual review at 1440, 1024, 768, and 390 px

See `REAL_ACCOUNT_TESTING.md` for Supabase configuration and blockers, and
`FUNCTIONAL_COVERAGE.md` for all 35 screens and missing feature work. The live
Supabase URL/key are not committed; use a public key only. The live check script
writes real data and requires explicit approval before execution.