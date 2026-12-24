-- Week 7b: what a studio pays the platform. One date decides everything: current_period_end, the day it has paid up to.
-- No row or no price = free: no reminder, never closed.

-- 1. Tables. Nothing used these three columns and the table was empty: the status is worked out from the date.
alter table public.subscriptions
  drop column plan, drop column status, drop column billing_provider,
  add column price_minor        int check (price_minor between 100 and 1000000),
  add column reminder_stage     smallint not null default 0,   -- last reminder sent (1 before, 2 due, 3 warning, 4 closed)
  add column reminder_for       timestamptz,                   -- the due date it was about
  add column reminder_at        timestamptz,
  add column auto_suspended_at  timestamptz,                   -- closed for non-payment, not by an admin
  add column stripe_livemode    boolean,
  add column stripe_checkout_id text,
  add constraint subscriptions_price_needs_date check (price_minor is null or current_period_end is not null);

create table public.subscription_payments (
  id                uuid primary key default gen_random_uuid(),
  studio_id         uuid not null references public.studios(id) on delete cascade,
  amount_minor      int not null check (amount_minor > 0),
  currency          text not null,
  months            smallint,
  method            text not null check (method in ('wave','orange_money','mtn_momo','moov_money','bank_transfer','cash','card')),
  reference         text,
  paid_until        timestamptz not null,
  stripe_invoice_id text unique,
  recorded_by       uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now()
);
create index on public.subscription_payments (studio_id, created_at desc);
create index on public.subscription_payments (recorded_by);
alter table public.subscription_payments enable row level security;
create policy subscription_payments_owner_read on public.subscription_payments for select to authenticated
  using (public.is_owner(studio_id));

-- Written only by the functions below and the server.
revoke all on public.subscriptions, public.subscription_payments from public, anon, authenticated;
grant select on public.subscriptions, public.subscription_payments to authenticated;
grant all on public.subscriptions, public.subscription_payments to service_role;

alter table public.admin_log drop constraint admin_log_action_check;
alter table public.admin_log add constraint admin_log_action_check check (action in
  ('visit','suspend','reopen','create_code','cancel_code','set_price','mark_paid','auto_suspend','auto_reopen'));

-- 2. Closing and reopening. Every function locks the subscription first, then the studio.
-- Reopens a studio closed for non-payment once it is free or less than 14 days late. A studio that can't go live any
-- more (no payment account, no room) stays closed, and the payment that led here is kept.
create function public.billing_try_reopen(p_studio uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions;
begin
  select * into s from public.subscriptions where studio_id = p_studio for update;
  if not found or s.auto_suspended_at is null then return 'open'; end if;
  if s.price_minor is not null and s.current_period_end + interval '14 days' <= now() then return 'still_closed'; end if;
  begin
    update public.studios set status = 'live' where id = p_studio and status = 'suspended';
  exception when raise_exception then
    return 'still_closed';
  end;
  update public.subscriptions set auto_suspended_at = null, updated_at = now() where studio_id = p_studio;
  insert into public.admin_log (admin_id, studio_id, action) values ((select auth.uid()), p_studio, 'auto_reopen');
  return 'reopened';
end $$;

-- Never without the 7-day warning, sent at least 7 days ago for this very date. p_due: the date the caller read.
create function public.billing_suspend(p_studio uuid, p_due timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.subscriptions
    where studio_id = p_studio and price_minor is not null and current_period_end = p_due
      and p_due + interval '14 days' <= now()
      and reminder_stage = 3 and reminder_for = p_due and reminder_at <= now() - interval '7 days'
    for update;
  if not found then return false; end if;
  update public.studios set status = 'suspended' where id = p_studio and status = 'live';
  if not found then return false; end if;
  update public.subscriptions set auto_suspended_at = now(), reminder_stage = 4, reminder_at = now(), updated_at = now()
   where studio_id = p_studio;
  insert into public.admin_log (studio_id, action) values (p_studio, 'auto_suspend');
  return true;
end $$;

-- 3. The admin
create function public.billing_amount(p_minor int, p_currency text) returns text
language sql immutable set search_path = '' as $$
  select case p_currency when 'EUR' then to_char(p_minor / 100.0, 'FM999990.00') else p_minor::text end || ' ' || p_currency;
$$;

-- p_price_minor null = free. p_due: a day in the studio's time zone, today or later, or the date already set.
create function public.admin_set_subscription(p_studio uuid, p_price_minor int, p_due date) returns text
language plpgsql security definer set search_path = '' as $$
declare st public.studios; s public.subscriptions; v_due timestamptz;
begin
  perform public.admin_check();
  select * into s from public.subscriptions where studio_id = p_studio for update;
  select * into st from public.studios where id = p_studio;
  if st.went_live_at is null then raise exception 'not_opened_yet'; end if;
  if s.stripe_subscription_id is not null then raise exception 'pays_by_card'; end if;
  if p_price_minor is null then
    update public.subscriptions set price_minor = null, updated_at = now() where studio_id = p_studio;
  else
    if p_due is null then raise exception 'invalid'; end if;
    if p_due = (s.current_period_end at time zone st.timezone)::date then
      v_due := s.current_period_end;
    elsif p_due < (now() at time zone st.timezone)::date then
      raise exception 'date_past';
    else
      v_due := p_due::timestamp at time zone st.timezone;
    end if;
    insert into public.subscriptions (studio_id, price_minor, current_period_end) values (p_studio, p_price_minor, v_due)
    on conflict (studio_id) do update
      set price_minor = excluded.price_minor, current_period_end = excluded.current_period_end, updated_at = now();
  end if;
  insert into public.admin_log (admin_id, studio_id, action, detail)
  values ((select auth.uid()), p_studio, 'set_price',
          case when p_price_minor is null then null else public.billing_amount(p_price_minor, st.currency::text) || ', ' || p_due end);
  return public.billing_try_reopen(p_studio);
end $$;

-- p_due: the date the admin saw. If it moved since, this payment was already recorded (double click, old tab).
create function public.admin_mark_paid(p_studio uuid, p_due timestamptz, p_months int, p_method text, p_reference text) returns text
language plpgsql security definer set search_path = '' as $$
declare st public.studios; s public.subscriptions; v_base timestamp; v_next timestamptz; v_ref text := nullif(trim(p_reference), '');
begin
  perform public.admin_check();
  select * into s from public.subscriptions where studio_id = p_studio for update;
  if s.price_minor is null then raise exception 'no_price'; end if;
  if s.stripe_subscription_id is not null then raise exception 'pays_by_card'; end if;
  if p_months is null or p_months not between 1 and 12 or coalesce(p_method, 'card') = 'card' then raise exception 'invalid'; end if;
  if p_due is distinct from s.current_period_end then raise exception 'already_recorded'; end if;
  select * into st from public.studios where id = p_studio;
  -- From the old date, so late days are not free; from today once the 14 days are over. Local time, so DST doesn't move it.
  v_base := case when s.current_period_end + interval '14 days' <= now()
                 then date_trunc('day', now() at time zone st.timezone) else s.current_period_end at time zone st.timezone end;
  v_next := (v_base + make_interval(months => p_months)) at time zone st.timezone;
  insert into public.subscription_payments (studio_id, amount_minor, currency, months, method, reference, paid_until, recorded_by)
  values (p_studio, s.price_minor * p_months, st.currency::text, p_months, p_method, v_ref, v_next, (select auth.uid()));
  update public.subscriptions set current_period_end = v_next, updated_at = now() where studio_id = p_studio;
  insert into public.admin_log (admin_id, studio_id, action, detail)
  values ((select auth.uid()), p_studio, 'mark_paid', concat_ws(', ', public.billing_amount(s.price_minor * p_months, st.currency::text), p_method, v_ref));
  return public.billing_try_reopen(p_studio);
end $$;

-- As in v13, plus: a studio closed for non-payment reopens by paying, by a new date, or by becoming free.
create or replace function public.admin_reopen_studio(p_studio uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions;
begin
  perform public.admin_check();
  select * into s from public.subscriptions where studio_id = p_studio for update;
  if s.auto_suspended_at is not null and s.price_minor is not null and s.current_period_end + interval '14 days' <= now() then
    raise exception 'unpaid';
  end if;
  update public.studios set status = 'live' where id = p_studio and status = 'suspended';
  if not found then raise exception 'not_suspended'; end if;
  update public.subscriptions set auto_suspended_at = null, updated_at = now() where studio_id = p_studio;
  insert into public.admin_log (admin_id, studio_id, action) values ((select auth.uid()), p_studio, 'reopen');
end $$;

-- 4. Stripe, called by the server with what Stripe answers. p_subscription null: the card stopped paying for good.
create function public.billing_card_sync(p_studio uuid, p_customer text, p_subscription text, p_livemode boolean,
                                         p_paid_until timestamptz, p_payments jsonb) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.subscriptions where studio_id = p_studio for update;
  if not found then raise exception 'no_subscription'; end if;
  update public.subscriptions
     set stripe_customer_id = coalesce(p_customer, stripe_customer_id), stripe_subscription_id = p_subscription,
         stripe_livemode = p_livemode, current_period_end = greatest(current_period_end, p_paid_until), updated_at = now()
   where studio_id = p_studio;
  insert into public.subscription_payments (studio_id, amount_minor, currency, method, paid_until, stripe_invoice_id, created_at)
  select p_studio, x.amount_minor, upper(x.currency), 'card', x.paid_until, x.invoice, x.paid_at
    from jsonb_to_recordset(p_payments) as x(invoice text, amount_minor int, currency text, paid_until timestamptz, paid_at timestamptz)
  on conflict (stripe_invoice_id) do nothing;
  return public.billing_try_reopen(p_studio);
end $$;

revoke all on function public.billing_try_reopen(uuid)                                       from public, anon, authenticated;
revoke all on function public.billing_suspend(uuid, timestamptz)                             from public, anon, authenticated;
revoke all on function public.billing_card_sync(uuid, text, text, boolean, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.billing_amount(int, text)                                      from public, anon, authenticated;
revoke all on function public.admin_set_subscription(uuid, int, date)                        from public, anon;
revoke all on function public.admin_mark_paid(uuid, timestamptz, int, text, text)            from public, anon;
grant execute on function public.billing_try_reopen(uuid)                                       to service_role;
grant execute on function public.billing_suspend(uuid, timestamptz)                             to service_role;
grant execute on function public.billing_card_sync(uuid, text, text, boolean, timestamptz, jsonb) to service_role;
grant execute on function public.admin_set_subscription(uuid, int, date)                        to authenticated;
grant execute on function public.admin_mark_paid(uuid, timestamptz, int, text, text)            to authenticated;
