-- ============================================================================
-- LSP Connect — fix Admin provider approve/reject
-- Non-destructive: no tables, columns, rows or data are dropped.
--
-- Run this in Supabase → SQL Editor only if the live provider_profiles UPDATE
-- policy or verification guard is missing/older. It recreates:
--   1. public.lsp_role() / public.lsp_is_admin() using profiles.role::text
--   2. lsp_providers_update policy allowing the provider's own user_id OR admin
--   3. verification guard so providers cannot change verification_status
--
-- provider_profiles is keyed by user_id and has no id column.
-- ============================================================================

create or replace function public.lsp_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select role::text from public.profiles where id = auth.uid()),
    'customer'
  );
$$;

create or replace function public.lsp_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.lsp_role() = 'admin';
$$;

revoke all on function public.lsp_role() from public, anon;
revoke all on function public.lsp_is_admin() from public, anon;
grant execute on function public.lsp_role() to authenticated, service_role;
grant execute on function public.lsp_is_admin() to authenticated, service_role;

-- Providers may still update their own listing, and admins may update any
-- provider. The verification guard below prevents non-admin status changes.
drop policy if exists lsp_providers_update on public.provider_profiles;
create policy lsp_providers_update on public.provider_profiles
for update to authenticated
using (user_id = (select auth.uid()) or public.lsp_is_admin())
with check (user_id = (select auth.uid()) or public.lsp_is_admin());

-- A provider may edit their own row, but changes to verification_status from a
-- non-admin are reverted to the previous value (so self-approval/rejection is
-- impossible while normal profile edits still succeed).
create or replace function public.lsp_guard_provider_verification()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  api_role text := current_user;
  trusted constant text[] := array[
    'postgres', 'supabase_admin', 'supabase_storage_admin',
    'supabase_auth_admin', 'service_role'
  ];
begin
  if api_role = any (trusted) then
    return new;
  end if;

  if api_role <> 'authenticated' then
    raise exception 'lsp_write_denied: role % may not write public.provider_profiles', api_role
      using errcode = '42501';
  end if;

  if public.lsp_is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.verification_status in ('approved', 'verified') then
      new.verification_status := 'pending';
    end if;
    return new;
  end if;

  if new.verification_status is distinct from old.verification_status then
    raise log 'lsp_guard_provider_verification: blocked % -> % for %',
      old.verification_status, new.verification_status, new.user_id;
    new.verification_status := old.verification_status;
  end if;
  return new;
end
$$;

drop trigger if exists lsp_guard_provider_verification on public.provider_profiles;
create trigger lsp_guard_provider_verification
before insert or update on public.provider_profiles
for each row execute function public.lsp_guard_provider_verification();

-- Post-run verification (read-only checks you can run in the SQL Editor):
-- select policyname, cmd, qual, with_check
-- from pg_policies
-- where schemaname = 'public' and tablename = 'provider_profiles';
--
-- select has_function_privilege('authenticated', 'public.lsp_is_admin()', 'EXECUTE') as auth_can_check_admin;
--
-- select user_id, verification_status
-- from public.provider_profiles
-- where user_id = '<provider-auth-user-id>';
