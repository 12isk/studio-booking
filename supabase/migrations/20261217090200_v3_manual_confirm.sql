-- Staff confirm a manual deposit, or release the slot; holds expire on a pg_cron job.

-- The only staff path out of 'hold'/'expired': it goes through apply_payment_success().
create or replace function public.confirm_manual_deposit(p_booking uuid, p_method text, p_reference text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_studio uuid;
  v_pay    uuid;
begin
  select studio_id into v_studio from public.bookings where id = p_booking for update;
  if v_studio is null or not public.is_member(v_studio) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('wave','orange_money','mtn_momo','moov_money','bank_transfer','cash') then
    raise exception 'bad_method' using errcode = '22023';
  end if;
  -- 'succeeded' is included so a second click returns 'duplicate' from apply_payment_success().
  select id into v_pay from public.payments
   where booking_id = p_booking and provider = 'manual'
   order by created_at desc limit 1;
  if v_pay is null then
    raise exception 'no_manual_payment' using errcode = 'P0002';
  end if;
  return public.apply_payment_success(v_pay, nullif(trim(p_reference), ''), p_method, null);
end $$;
revoke all on function public.confirm_manual_deposit(uuid, text, text) from public, anon;
grant execute on function public.confirm_manual_deposit(uuid, text, text) to authenticated;

-- Staff know the guest won't pay: free the slot now instead of waiting for the hold to run out.
create or replace function public.release_manual_hold(p_booking uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_b public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking for update;
  if v_b.id is null or not public.is_member(v_b.studio_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_b.status <> 'hold' then
    raise exception 'not_hold' using errcode = '22023';
  end if;
  update public.bookings set status = 'expired', hold_expires_at = now() where id = p_booking;
  update public.payments set status = 'failed' where booking_id = p_booking and status = 'pending';
end $$;
revoke all on function public.release_manual_hold(uuid) from public, anon;
grant execute on function public.release_manual_hold(uuid) to authenticated;

-- Same as v1, except a late-payment refund on a manual payment can only be done by hand.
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

  insert into public.refunds (studio_id, booking_id, payment_id, amount_minor, reason, status)
  values (v_b.studio_id, v_b.id, v_pay.id, v_pay.amount_minor, 'late_payment',
          case when v_pay.provider = 'manual' then 'manual_required'::public.refund_status
               else 'pending'::public.refund_status end)
  on conflict (payment_id, reason) do nothing;
  return 'refund_late_payment';
end $$;
revoke all on function public.apply_payment_success(uuid, text, text, text) from public, anon, authenticated;

-- Holds past their deadline become 'expired' (busy_ranges already ignores them; this keeps the rows honest).
create or replace function public.expire_holds()
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  with e as (
    update public.bookings set status = 'expired'
     where status = 'hold' and hold_expires_at < now()
    returning id
  ), p as (
    update public.payments set status = 'expired'
     where status = 'pending' and booking_id in (select id from e)
    returning 1
  )
  select count(*) into v_count from e;
  return v_count;
end $$;
revoke all on function public.expire_holds() from public, anon, authenticated;

select cron.schedule('expire-holds', '* * * * *', 'select public.expire_holds()');
