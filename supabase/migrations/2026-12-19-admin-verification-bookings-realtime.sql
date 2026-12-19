-- LSP Connect: narrowly scoped admin verification + booking Realtime enablement
-- Target project verified for this app: ndaigwhiheobhzcabpzt
-- STATUS: PREPARED ONLY. Do NOT run against the production project without approval.
--
-- Preconditions observed during read-only inspection:
--   * public.provider_profiles has RLS enabled.
--   * provider_update_self permits owner updates only while verification_status='pending'.
--   * No administrator UPDATE policy was present for provider_profiles.
--   * public.current_app_role() is SECURITY DEFINER and reads profiles.role for auth.uid().
--   * supabase_realtime publication currently contains zero tables.
--   * bookings already has participant/admin SELECT and UPDATE policies.
--
-- This migration grants authenticated admins UPDATE access to provider_profiles
-- (including verification_status), without broadening customer/provider rights,
-- and adds only public.bookings to Realtime. It does not create accounts, modify
-- rows, disable RLS, alter Auth settings, or publish sensitive profile tables.

BEGIN;

DROP POLICY IF EXISTS lsp_admin_update_provider_profiles ON public.provider_profiles;
CREATE POLICY lsp_admin_update_provider_profiles
  ON public.provider_profiles
  FOR UPDATE
  TO authenticated
  USING (public.current_app_role() = 'admin'::public.app_role)
  WITH CHECK (public.current_app_role() = 'admin'::public.app_role);

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    RAISE EXCEPTION 'Required publication supabase_realtime does not exist; no Realtime change made.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'bookings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
  END IF;
END
$migration$;

COMMENT ON POLICY lsp_admin_update_provider_profiles ON public.provider_profiles IS
  'Allows authenticated admin accounts (profiles.role=admin) to manage provider profile verification; ordinary provider updates remain governed by provider_update_self.';

COMMIT;

-- Post-apply verification (run separately after approval):
--   SELECT policyname, cmd, qual, with_check FROM pg_policies
--     WHERE schemaname='public' AND tablename='provider_profiles'
--       AND policyname='lsp_admin_update_provider_profiles';
--   SELECT pubname, schemaname, tablename FROM pg_publication_tables
--     WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='bookings';
--
-- If rollback is approved, run:
--   DROP POLICY IF EXISTS lsp_admin_update_provider_profiles ON public.provider_profiles;
--   ALTER PUBLICATION supabase_realtime DROP TABLE public.bookings;
