-- Code review fixes (2026-12-15).
-- Guards below are SECURITY INVOKER on purpose: current_user is 'authenticated' for
-- dashboard users, and the function owner (postgres) inside security-definer functions
-- such as apply_payment_success(), and the service role for server code.

-- 1. occupied must follow during on every write, whatever columns change.
drop trigger bookings_before_write on public.bookings;
create trigger bookings_before_write
  before insert or update on public.bookings
  for each row execute function public.bookings_before_write();

-- 2. Staff can't move bookings in or out of hold, revive expired ones, or move them to another studio.
create or replace function public.bookings_staff_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    if new.status not in ('pending_approval','confirmed') then
      raise exception 'manual_booking_status';
    end if;
    return new;
  end if;
  if new.studio_id <> old.studio_id then raise exception 'booking_studio_immutable'; end if;
  if new.status is distinct from old.status
     and (old.status in ('hold','expired') or new.status in ('hold','expired')) then
    raise exception 'hold_status_payment_only';
  end if;
  return new;
end $$;
create trigger bookings_staff_guard before insert or update on public.bookings
  for each row execute function public.bookings_staff_guard();

-- 3. Owners can't leave or enter 'suspended', or change country, currency or went_live_at.
create or replace function public.studios_owner_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' or public.is_platform_admin() then return new; end if;
  if (old.status = 'suspended' or new.status = 'suspended') and new.status is distinct from old.status then
    raise exception 'suspension_admin_only';
  end if;
  if new.country is distinct from old.country or new.currency is distinct from old.currency
     or new.went_live_at is distinct from old.went_live_at then
    raise exception 'studio_field_admin_only';
  end if;
  return new;
end $$;
create trigger studios_owner_guard before update on public.studios
  for each row execute function public.studios_owner_guard();

-- 4. Only the server (service role) verifies a custom domain.
create or replace function public.domains_owner_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    if new.verified_at is not null then raise exception 'domain_verified_by_server'; end if;
  elsif new.verified_at is distinct from old.verified_at or new.hostname <> old.hostname
        or new.studio_id <> old.studio_id then
    raise exception 'domain_verified_by_server';
  end if;
  return new;
end $$;
create trigger domains_owner_guard before insert or update on public.studio_domains
  for each row execute function public.domains_owner_guard();

-- 5. Storage policy: don't cast non-uuid folder names.
drop policy branding_owner_write on storage.objects;
create policy branding_owner_write on storage.objects for all to authenticated
  using (bucket_id = 'branding'
         and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
                  then public.is_owner(((storage.foldername(name))[1])::uuid) else false end)
  with check (bucket_id = 'branding'
         and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
                  then public.is_owner(((storage.foldername(name))[1])::uuid) else false end);

-- 6. A studio always keeps at least one owner.
create or replace function public.members_last_owner_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner')
     and not exists (select 1 from public.studio_members
                      where studio_id = old.studio_id and role = 'owner' and user_id <> old.user_id)
     and exists (select 1 from public.studios where id = old.studio_id) then
    raise exception 'last_owner';
  end if;
  return coalesce(new, old);
end $$;
create trigger members_last_owner_guard before update or delete on public.studio_members
  for each row execute function public.members_last_owner_guard();

revoke all on function public.bookings_staff_guard()      from public, anon, authenticated;
revoke all on function public.studios_owner_guard()       from public, anon, authenticated;
revoke all on function public.domains_owner_guard()       from public, anon, authenticated;
revoke all on function public.members_last_owner_guard()  from public, anon, authenticated;
