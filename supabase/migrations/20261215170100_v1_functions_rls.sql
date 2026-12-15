create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()));
$$;

create or replace function public.is_member(p_studio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studio_members
                  where studio_id = p_studio and user_id = (select auth.uid()))
      or public.is_platform_admin();
$$;

create or replace function public.is_owner(p_studio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studio_members
                  where studio_id = p_studio and user_id = (select auth.uid()) and role = 'owner')
      or public.is_platform_admin();
$$;

create or replace function public.studio_is_live(p_studio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studios where id = p_studio and status = 'live');
$$;

create or replace function public.busy_ranges(p_studio uuid, p_from timestamptz, p_to timestamptz)
returns table (room_id uuid, busy tstzrange)
language sql stable security definer set search_path = '' as $$
  select b.room_id, b.occupied
    from public.bookings b
   where public.studio_is_live(p_studio)
     and p_to - p_from <= interval '62 days'
     and b.studio_id = p_studio
     and b.status in ('hold','pending_approval','confirmed')
     and not (b.status = 'hold' and b.hold_expires_at < now())
     and b.occupied && tstzrange(p_from, p_to)
  union all
  select r.id, bs.during
    from public.blocked_slots bs
    join public.rooms r on r.studio_id = bs.studio_id and (bs.room_id is null or bs.room_id = r.id)
   where public.studio_is_live(p_studio)
     and bs.studio_id = p_studio
     and bs.during && tstzrange(p_from, p_to);
$$;
grant execute on function public.busy_ranges(uuid, timestamptz, timestamptz) to anon, authenticated;

create or replace function public.mark_refund_done(p_refund uuid, p_reference text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_studio uuid;
begin
  select studio_id into v_studio from public.refunds
   where id = p_refund and status in ('manual_required','failed') for update;
  if v_studio is null or not public.is_member(v_studio) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.refunds
     set status = 'manual_done', manual_reference = nullif(trim(p_reference), ''),
         handled_by = (select auth.uid()), handled_at = now()
   where id = p_refund;
end $$;
revoke all on function public.mark_refund_done(uuid, text) from public, anon;
grant execute on function public.mark_refund_done(uuid, text) to authenticated;

create or replace function studios_go_live_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'live' and old.status is distinct from 'live' then
    if not exists (select 1 from public.payment_accounts
                    where studio_id = new.id and charges_enabled) then
      raise exception 'payments_not_connected';
    end if;
    if not exists (select 1 from public.rooms where studio_id = new.id and is_active)
       or not exists (select 1 from public.offerings where studio_id = new.id and is_active)
       or not exists (select 1 from public.opening_hours where studio_id = new.id) then
      raise exception 'setup_incomplete';
    end if;
    new.went_live_at := coalesce(new.went_live_at, now());
  end if;
  return new;
end $$;
create trigger studios_go_live before update of status on studios
  for each row execute function studios_go_live_guard();

alter table studios          enable row level security;
alter table studio_domains   enable row level security;
alter table studio_members   enable row level security;
alter table platform_admins  enable row level security;
alter table blocked_slots    enable row level security;
alter table bookings         enable row level security;
alter table booking_events   enable row level security;
alter table payment_accounts enable row level security;
alter table payments         enable row level security;
alter table refunds          enable row level security;
alter table webhook_events   enable row level security;
alter table lookup_codes     enable row level security;
alter table email_log        enable row level security;
alter table subscriptions    enable row level security;

create policy studios_public_read on studios for select to anon, authenticated
  using (status = 'live');
create policy studios_member_read on studios for select to authenticated
  using (public.is_member(id));
create policy studios_owner_update on studios for update to authenticated
  using (public.is_owner(id)) with check (public.is_owner(id));

create policy domains_public_read on studio_domains for select to anon, authenticated
  using (verified_at is not null);
create policy domains_owner_all on studio_domains for all to authenticated
  using (public.is_owner(studio_id)) with check (public.is_owner(studio_id));

create policy members_read on studio_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_owner(studio_id));
create policy members_owner_write on studio_members for all to authenticated
  using (public.is_owner(studio_id)) with check (public.is_owner(studio_id));

do $$
declare t text;
begin
  foreach t in array array['rooms','opening_hours','offerings','addons'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %1$s_public_read on %1$I for select to anon, authenticated
                    using (public.studio_is_live(studio_id))', t);
    execute format('create policy %1$s_member_read on %1$I for select to authenticated
                    using (public.is_member(studio_id))', t);
    execute format('create policy %1$s_owner_write on %1$I for all to authenticated
                    using (public.is_owner(studio_id)) with check (public.is_owner(studio_id))', t);
  end loop;
end $$;

create policy blocks_member_all on blocked_slots for all to authenticated
  using (public.is_member(studio_id)) with check (public.is_member(studio_id));

create policy bookings_member_read on bookings for select to authenticated
  using (public.is_member(studio_id));
create policy bookings_member_insert on bookings for insert to authenticated
  with check (public.is_member(studio_id) and source = 'manual');
create policy bookings_member_update on bookings for update to authenticated
  using (public.is_member(studio_id)) with check (public.is_member(studio_id));

create policy booking_events_member_read on booking_events for select to authenticated
  using (public.is_member(studio_id));

create policy payment_accounts_owner_read on payment_accounts for select to authenticated
  using (public.is_owner(studio_id));
create policy payments_member_read on payments for select to authenticated
  using (public.is_member(studio_id));
create policy refunds_member_read on refunds for select to authenticated
  using (public.is_member(studio_id));
create policy email_log_member_read on email_log for select to authenticated
  using (public.is_member(studio_id));
create policy subscriptions_owner_read on subscriptions for select to authenticated
  using (public.is_owner(studio_id));

insert into storage.buckets (id, name, public) values ('branding', 'branding', true)
  on conflict (id) do nothing;
create policy branding_owner_write on storage.objects for all to authenticated
  using (bucket_id = 'branding' and public.is_owner(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'branding' and public.is_owner(((storage.foldername(name))[1])::uuid));

create or replace function public.apply_payment_success(
  p_payment uuid, p_provider_payment_id text, p_method text, p_payer_phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_pay    public.payments;
  v_b      public.bookings;
  v_s      public.studios;
  v_target public.booking_status;
begin
  update public.payments
     set status = 'succeeded', provider_payment_id = p_provider_payment_id,
         method = p_method, payer_phone = p_payer_phone, succeeded_at = now()
   where id = p_payment and status <> 'succeeded'
  returning * into v_pay;
  if not found then return 'duplicate'; end if;            -- webhook replay: nothing to do

  select * into v_b from public.bookings where id = v_pay.booking_id for update;
  select * into v_s from public.studios  where id = v_b.studio_id;
  v_target := case v_s.booking_mode when 'instant' then 'confirmed'::public.booking_status
                                    else 'pending_approval'::public.booking_status end;

  if v_b.status in ('hold','expired') then
    begin
      update public.bookings
         set status = v_target, hold_expires_at = null,
             confirmed_at       = case when v_target = 'confirmed' then now() end,
             request_expires_at = case when v_target = 'pending_approval'
                                       then now() + make_interval(hours => v_s.request_expiry_hours) end
       where id = v_b.id;
      return v_target::text;                               -- 'confirmed' | 'pending_approval'
    exception when exclusion_violation then
      null;                                                -- hold expired and someone else took the slot
    end;
  end if;

  insert into public.refunds (studio_id, booking_id, payment_id, amount_minor, reason)
  values (v_b.studio_id, v_b.id, v_pay.id, v_pay.amount_minor, 'late_payment')
  on conflict (payment_id, reason) do nothing;
  return 'refund_late_payment';
end $$;
revoke all on function public.apply_payment_success(uuid, text, text, text) from public, anon, authenticated;

-- trigger functions should not be callable through the API
revoke all on function public.bookings_before_write() from public, anon, authenticated;
revoke all on function public.log_booking_status() from public, anon, authenticated;
revoke all on function public.studios_go_live_guard() from public, anon, authenticated;
