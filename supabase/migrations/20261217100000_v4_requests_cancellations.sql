-- Week 4A: staff approve / decline requests, cancel confirmed bookings, requests expire on a cron job.
-- Every change that can owe the guest money goes through these functions, which write the refund row
-- in the same transaction. Staff can no longer set declined / cancelled_* with a direct update.

-- 1. Guard: same rules as v1_review_fixes, plus no direct move into declined / cancelled_*.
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
  if new.status is distinct from old.status
     and new.status in ('declined','cancelled_by_studio','cancelled_by_client') then
    raise exception 'status_via_rpc_only';
  end if;
  return new;
end $$;

-- 2. Internal: refund the booking's succeeded deposit in full. Returns the refund status, or 'none'.
create or replace function public.queue_full_refund(p_booking uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_pay    public.payments;
  v_status public.refund_status;
begin
  select * into v_pay from public.payments
   where booking_id = p_booking and status = 'succeeded'
   order by succeeded_at desc nulls last limit 1;
  if v_pay.id is null then return 'none'; end if;
  v_status := case when v_pay.provider = 'manual' then 'manual_required'::public.refund_status
                   else 'pending'::public.refund_status end;
  insert into public.refunds (studio_id, booking_id, payment_id, amount_minor, reason, status)
  values (v_pay.studio_id, p_booking, v_pay.id, v_pay.amount_minor, p_reason, v_status)
  on conflict (payment_id, reason) do nothing;
  return v_status::text;
end $$;
revoke all on function public.queue_full_refund(uuid, text) from public, anon, authenticated;

-- 3. Staff accept a request.
create or replace function public.approve_request(p_booking uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_b public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking for update;
  if v_b.id is null or not public.is_member(v_b.studio_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_b.status <> 'pending_approval' then
    raise exception 'not_pending' using errcode = '22023';
  end if;
  if lower(v_b.during) <= now() then
    raise exception 'started' using errcode = '22023';
  end if;
  update public.bookings set status = 'confirmed', confirmed_at = now(), request_expires_at = null
   where id = p_booking;
  return 'confirmed';
end $$;
revoke all on function public.approve_request(uuid) from public, anon;
grant execute on function public.approve_request(uuid) to authenticated;

-- 4. Staff refuse a request: deposit refunded in full.
create or replace function public.decline_request(p_booking uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_b public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking for update;
  if v_b.id is null or not public.is_member(v_b.studio_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_b.status <> 'pending_approval' then
    raise exception 'not_pending' using errcode = '22023';
  end if;
  update public.bookings
     set status = 'declined', cancelled_at = now(), request_expires_at = null,
         cancel_reason = nullif(trim(left(p_reason, 300)), '')
   where id = p_booking;
  return public.queue_full_refund(p_booking, 'declined');
end $$;
revoke all on function public.decline_request(uuid, text) from public, anon;
grant execute on function public.decline_request(uuid, text) to authenticated;

-- 5. Studio cancels a confirmed session before it starts: deposit refunded in full.
create or replace function public.cancel_booking_by_studio(p_booking uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_b public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking for update;
  if v_b.id is null or not public.is_member(v_b.studio_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_b.status <> 'confirmed' then
    raise exception 'not_confirmed' using errcode = '22023';
  end if;
  if lower(v_b.during) <= now() then
    raise exception 'started' using errcode = '22023';
  end if;
  update public.bookings
     set status = 'cancelled_by_studio', cancelled_at = now(),
         cancel_reason = nullif(trim(left(p_reason, 300)), '')
   where id = p_booking;
  return public.queue_full_refund(p_booking, 'studio_cancel');
end $$;
revoke all on function public.cancel_booking_by_studio(uuid, text) from public, anon;
grant execute on function public.cancel_booking_by_studio(uuid, text) to authenticated;

-- 6. Requests nobody answered in time, or whose session has started, are declined and refunded.
create or replace function public.expire_requests()
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_id    uuid;
  v_count int := 0;
begin
  for v_id in
    select id from public.bookings
     where status = 'pending_approval'
       and (request_expires_at < now() or lower(during) <= now())
     for update skip locked
  loop
    update public.bookings
       set status = 'declined', cancelled_at = now(), cancel_reason = 'request_expired'
     where id = v_id;
    perform public.queue_full_refund(v_id, 'request_expired');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.expire_requests() from public, anon, authenticated;

select cron.schedule('expire-requests', '*/5 * * * *', 'select public.expire_requests()');
