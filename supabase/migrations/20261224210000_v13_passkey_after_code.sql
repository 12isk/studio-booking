-- A passkey counts only when it was added after the phone code was confirmed. created_at is when the QR code was shown:
-- until the code is confirmed, Supabase still lets a password session add a passkey. Supabase writes updated_at when the
-- factor becomes verified (or is renamed), not when a code is checked later.
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()))
     and (
       coalesce((select auth.jwt())->>'aal', '') = 'aal2'
       or (
         coalesce((select auth.jwt())->'amr' @> '[{"method":"passkey"}]', false)
         and exists (select 1 from auth.mfa_factors f
                      where f.user_id = (select auth.uid()) and f.status = 'verified')
         and not exists (select 1 from auth.webauthn_credentials w
                          where w.user_id = (select auth.uid())
                            and w.created_at <= (select min(f.updated_at) from auth.mfa_factors f
                                                  where f.user_id = (select auth.uid()) and f.status = 'verified'))
       )
     );
$$;
