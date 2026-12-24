-- When the phone code was confirmed, recorded by us. v13_passkey_after_code compared passkeys with mfa_factors.updated_at,
-- but Supabase moves that date each time a code is asked for, so every code entry switched off the passkeys added before it.
alter table public.platform_admins
  add column code_factor_id uuid,
  add column code_confirmed_at timestamptz;

-- Admins already set up: the first time Supabase accepted a code from the phone they still use.
update public.platform_admins a
   set code_factor_id = c.factor_id, code_confirmed_at = c.at
  from (select distinct on (f.user_id) f.user_id, h.factor_id, h.verified_at as at
          from auth.mfa_factors f join auth.mfa_challenges h on h.factor_id = f.id
         where f.status = 'verified' and h.verified_at is not null
         order by f.user_id, h.verified_at) c
 where c.user_id = a.user_id;

-- When the caller's code was confirmed; null if that phone is gone or nothing was recorded.
create function public.admin_code_date() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select a.code_confirmed_at from public.platform_admins a
   where a.user_id = (select auth.uid())
     and exists (select 1 from auth.mfa_factors f
                  where f.id = a.code_factor_id and f.user_id = a.user_id and f.status = 'verified');
$$;

-- Called after each accepted code. Only the first one from a phone counts: later ones change nothing.
create function public.admin_code_confirmed() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select auth.jwt())->>'aal', '') <> 'aal2'
     or not exists (select 1 from public.platform_admins where user_id = (select auth.uid())) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if public.admin_code_date() is not null then return; end if;
  update public.platform_admins a set code_factor_id = f.id, code_confirmed_at = now()
    from (select id from auth.mfa_factors
           where user_id = (select auth.uid()) and status = 'verified' order by created_at limit 1) f
   where a.user_id = (select auth.uid());
end $$;

-- Same rule as before, with our own date. No date, no passkey: the code is asked for.
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()))
     and (
       coalesce((select auth.jwt())->>'aal', '') = 'aal2'
       or (
         coalesce((select auth.jwt())->'amr' @> '[{"method":"passkey"}]', false)
         and public.admin_code_date() is not null
         and not exists (select 1 from auth.webauthn_credentials w
                          where w.user_id = (select auth.uid()) and w.created_at <= public.admin_code_date())
       )
     );
$$;

revoke all on function public.admin_code_date()      from public, anon;
revoke all on function public.admin_code_confirmed() from public, anon;
grant execute on function public.admin_code_date()      to authenticated;
grant execute on function public.admin_code_confirmed() to authenticated;
