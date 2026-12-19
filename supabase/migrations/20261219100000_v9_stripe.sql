-- Week 5: card deposits through Stripe Connect.
-- 1. Which kind of key made the account (test and live never mix), when a checkout was closed or settled,
--    and when a refund nobody handled was signalled.
-- No new table: the existing RLS policies and grants cover these columns (read only for dashboard users).
alter table public.payment_accounts add column stripe_livemode boolean;
alter table public.payment_accounts add constraint stripe_needs_account check (
  provider <> 'stripe' or (stripe_account_id is not null and stripe_livemode is not null));

alter table public.payments add column checkout_closed_at timestamptz;
create index payments_open_checkouts on public.payments (created_at)
  where provider = 'stripe' and checkout_closed_at is null;

alter table public.refunds add column studio_alerted_at timestamptz;
alter table public.refunds add column admin_alerted_at timestamptz;

-- 2. A payment that lands after the session started is refunded, never confirmed.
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

  if v_b.status in ('hold','expired') and lower(v_b.during) <= now() then
    update public.bookings set status = 'expired' where id = v_b.id and status = 'hold';
    perform public.queue_refund(v_b.id, 'late_payment', 100);
    return 'refund_late_started';
  end if;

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
grant execute on function public.apply_payment_success(uuid, text, text, text) to service_role;
