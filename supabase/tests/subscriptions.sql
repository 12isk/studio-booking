-- Studio subscriptions: prices, payments, closing after 14 unpaid days, reopening (v15_subscriptions).
-- Uses its own users and studios. Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- Expected:
--   price_before_opening:not_opened_yet price_set:open due_is_local_midnight:ok stranger_sets_price:denied owner_sets_price:denied
--   owner_updates_row:denied owner_reads:1 staff_reads:0 anon_reads:denied date_past:date_past late_keeps_its_date:open
--   mark_paid:open one_month_later:ok paid_twice:already_recorded payments:1 three_months_amount:ok dst_midnight:ok jan31:feb_end
--   suspend_too_early:false suspend_without_warning:false suspend_fresh_warning:false suspend_ok:true suspend_again:false suspend_free:false
--   suspend_after_payment:false admin_reopens_unpaid:unpaid paid_reopens:reopened paid_from_today:ok
--   manual_suspension_then_paid:suspended paid_cannot_reopen:still_closed payment_kept:1 reopens_once_fixed:reopened free_reopens:reopened
--   card_sync:open card_locks_price:pays_by_card card_locks_paid:pays_by_card card_invoice_twice:1 card_date_never_back:ok
--   card_ended_keeps_date:ok service_functions_for_owner:denied logged:auto_reopen+auto_suspend+mark_paid+set_price
create or replace function pg_temp.mk_user(mail text) returns uuid language plpgsql as $f$
declare u uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role) values (u, mail, 'authenticated', 'authenticated');
  return u;
end $f$;
create or replace function pg_temp.act_as(u uuid, aal text default 'aal1') returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, true);
end $f$;
create or replace function pg_temp.mk_studio(p_slug text, p_live boolean, p_currency text default 'XOF', p_tz text default 'Africa/Abidjan')
returns uuid language plpgsql as $f$
declare s uuid;
begin
  insert into public.studios (slug, name, country, currency, timezone, booking_mode)
  values (p_slug, p_slug, case p_currency when 'EUR' then 'FR' else 'CI' end, p_currency, p_tz, 'instant') returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R');
  insert into public.offerings (studio_id, kind, name, price_minor) values (s, 'hourly', 'H', 10000);
  insert into public.opening_hours (studio_id, weekday, start_minute, end_minute) values (s, 1, 600, 1200);
  insert into public.payment_accounts (studio_id, provider, stripe_account_id, stripe_livemode, charges_enabled)
  values (s, 'stripe', 'acct_' || p_slug, false, true);
  if p_live then update public.studios set status = 'live' where id = s; end if;
  return s;
end $f$;
-- Puts the due date p_days ago, with the last reminder p_stage sent p_warned days ago for that date.
create or replace function pg_temp.late(s uuid, p_days int, p_stage int, p_warned int) returns timestamptz language plpgsql as $f$
declare d timestamptz := date_trunc('day', now()) - make_interval(days => p_days);
begin
  update public.subscriptions set current_period_end = d, reminder_for = d, reminder_stage = p_stage,
         reminder_at = now() - make_interval(days => p_warned) where studio_id = s;
  return d;
end $f$;
create or replace function pg_temp.due(s uuid) returns timestamptz language sql as $f$
  select current_period_end from public.subscriptions where studio_id = s;
$f$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $f$
declare v text;
begin
  execute q into v; return coalesce(v, 'ok');
exception when insufficient_privilege then return 'denied';
          when others then return sqlerrm;
end $f$;

do $$
declare
  res text := ''; v text; n int; d timestamptz; y int := extract(year from now())::int + 1;
  adm uuid := pg_temp.mk_user('bill-admin@example.invalid');
  own uuid := pg_temp.mk_user('bill-owner@example.invalid');
  stf uuid := pg_temp.mk_user('bill-staff@example.invalid');
  a uuid; fr uuid; dr uuid; m uuid; k uuid; soon date := (now() + interval '20 days')::date;
begin
  a  := pg_temp.mk_studio('bill-abidjan', true);
  fr := pg_temp.mk_studio('bill-paris', true, 'EUR', 'Europe/Paris');
  dr := pg_temp.mk_studio('bill-draft', false);
  m  := pg_temp.mk_studio('bill-manual', true);
  k  := pg_temp.mk_studio('bill-broken', true);
  insert into public.studio_members (studio_id, user_id, role) values (a, own, 'owner'), (a, stf, 'staff');
  insert into public.platform_admins values (adm);

  perform pg_temp.act_as(adm, 'aal2');
  execute 'set local role authenticated';
  res := concat(res, 'price_before_opening:', pg_temp.try(format('select public.admin_set_subscription(%L, 15000, %L)', dr, soon)), ' ');
  res := concat(res, 'price_set:', pg_temp.try(format('select public.admin_set_subscription(%L, 15000, %L)', a, soon)), ' ');
  perform public.admin_set_subscription(fr, 2900, make_date(y, 3, 15));
  res := concat(res, 'due_is_local_midnight:', case when pg_temp.due(fr) = make_date(y, 3, 15)::timestamp at time zone 'Europe/Paris' then 'ok' else 'BAD' end, ' ');
  perform pg_temp.act_as(stf, 'aal2');
  res := concat(res, 'stranger_sets_price:', pg_temp.try(format('select public.admin_set_subscription(%L, 100, %L)', a, soon)), ' ');
  perform pg_temp.act_as(own, 'aal2');
  res := concat(res, 'owner_sets_price:', pg_temp.try(format('select public.admin_set_subscription(%L, 100, %L)', a, soon)), ' ');
  res := concat(res, 'owner_updates_row:', pg_temp.try(format('update public.subscriptions set price_minor = null where studio_id = %L', a)), ' ');
  select count(*) into n from public.subscriptions where studio_id = a;
  res := concat(res, 'owner_reads:', n, ' ');
  perform pg_temp.act_as(stf);
  select count(*) into n from public.subscriptions where studio_id = a;
  res := concat(res, 'staff_reads:', n, ' ');
  execute 'reset role';
  execute 'set local role anon';
  res := concat(res, 'anon_reads:', pg_temp.try('select count(*) from public.subscriptions'), ' ');
  execute 'reset role';

  perform pg_temp.act_as(adm, 'aal2');
  res := concat(res, 'date_past:', pg_temp.try(format('select public.admin_set_subscription(%L, 15000, %L)', a, (now() - interval '2 days')::date)), ' ');
  d := pg_temp.late(a, 3, 2, 3);
  res := concat(res, 'late_keeps_its_date:', pg_temp.try(format('select public.admin_set_subscription(%L, 15000, %L)', a, d::date)), ' ');

  -- Payments
  perform public.admin_set_subscription(a, 15000, soon);
  d := pg_temp.due(a);
  res := concat(res, 'mark_paid:', pg_temp.try(format('select public.admin_mark_paid(%L, %L, 1, ''wave'', ''T1'')', a, d)), ' ');
  res := concat(res, 'one_month_later:', case when pg_temp.due(a) = d + interval '1 month' then 'ok' else 'BAD' end, ' ');
  res := concat(res, 'paid_twice:', pg_temp.try(format('select public.admin_mark_paid(%L, %L, 1, ''wave'', ''T1'')', a, d)), ' ');
  select count(*) into n from public.subscription_payments where studio_id = a;
  res := concat(res, 'payments:', n, ' ');
  perform public.admin_mark_paid(a, pg_temp.due(a), 3, 'cash', null);
  select count(*) into n from public.subscription_payments where studio_id = a and amount_minor = 45000 and months = 3 and recorded_by = adm;
  res := concat(res, 'three_months_amount:', case n when 1 then 'ok' else 'BAD' end, ' ');
  perform public.admin_mark_paid(fr, pg_temp.due(fr), 1, 'bank_transfer', null);
  res := concat(res, 'dst_midnight:', case when pg_temp.due(fr) = make_date(y, 4, 15)::timestamp at time zone 'Europe/Paris' then 'ok' else 'BAD' end, ' ');
  perform public.admin_set_subscription(a, 15000, make_date(y, 1, 31));
  perform public.admin_mark_paid(a, pg_temp.due(a), 1, 'wave', null);
  res := concat(res, 'jan31:', case when pg_temp.due(a)::date = make_date(y, 3, 1) - 1 then 'feb_end' else pg_temp.due(a)::text end, ' ');

  -- Closing
  d := pg_temp.late(a, 13, 3, 7);
  res := concat(res, 'suspend_too_early:', public.billing_suspend(a, d)::text, ' ');
  d := pg_temp.late(a, 20, 2, 9);
  res := concat(res, 'suspend_without_warning:', public.billing_suspend(a, d)::text, ' ');
  d := pg_temp.late(a, 20, 3, 6);
  res := concat(res, 'suspend_fresh_warning:', public.billing_suspend(a, d)::text, ' ');
  d := pg_temp.late(a, 20, 3, 7);
  res := concat(res, 'suspend_ok:', public.billing_suspend(a, d)::text, ' ');
  res := concat(res, 'suspend_again:', public.billing_suspend(a, d)::text, ' ');
  perform public.admin_set_subscription(m, 15000, soon);
  perform public.admin_set_subscription(m, null, null);
  d := pg_temp.late(m, 20, 3, 7);
  res := concat(res, 'suspend_free:', public.billing_suspend(m, d)::text, ' ');
  perform public.admin_set_subscription(m, 15000, soon);
  d := pg_temp.late(m, 20, 3, 7);
  perform public.admin_mark_paid(m, d, 1, 'wave', null);
  res := concat(res, 'suspend_after_payment:', public.billing_suspend(m, d)::text, ' ');

  -- Reopening
  res := concat(res, 'admin_reopens_unpaid:', pg_temp.try(format('select public.admin_reopen_studio(%L)', a)), ' ');
  res := concat(res, 'paid_reopens:', public.admin_mark_paid(a, pg_temp.due(a), 1, 'wave', null), ' ');
  res := concat(res, 'paid_from_today:', case when pg_temp.due(a) = date_trunc('day', now()) + interval '1 month'
    and (select status from public.studios where id = a) = 'live' then 'ok' else 'BAD' end, ' ');
  perform public.admin_suspend_studio(m, 'other reason');
  perform public.admin_mark_paid(m, pg_temp.due(m), 1, 'wave', null);
  res := concat(res, 'manual_suspension_then_paid:', (select status from public.studios where id = m), ' ');
  perform public.admin_set_subscription(k, 15000, soon);
  d := pg_temp.late(k, 20, 3, 7);
  perform public.billing_suspend(k, d);
  update public.payment_accounts set charges_enabled = false where studio_id = k;
  res := concat(res, 'paid_cannot_reopen:', public.admin_mark_paid(k, d, 1, 'wave', null), ' ');
  select count(*) into n from public.subscription_payments where studio_id = k;
  res := concat(res, 'payment_kept:', n, ' ');
  update public.payment_accounts set charges_enabled = true where studio_id = k;
  res := concat(res, 'reopens_once_fixed:', public.billing_try_reopen(k), ' ');
  d := pg_temp.late(k, 20, 3, 7);
  perform public.billing_suspend(k, d);
  res := concat(res, 'free_reopens:', public.admin_set_subscription(k, null, null), ' ');

  -- Card
  d := pg_temp.due(fr);
  v := format('select public.billing_card_sync(%L, ''cus_b'', ''sub_b'', false, %L, %L)', fr, d + interval '1 month',
    jsonb_build_array(jsonb_build_object('invoice', 'in_b', 'amount_minor', 2900, 'currency', 'eur', 'paid_until', d + interval '1 month', 'paid_at', now())));
  res := concat(res, 'card_sync:', pg_temp.try(v), ' ');
  res := concat(res, 'card_locks_price:', pg_temp.try(format('select public.admin_set_subscription(%L, 3900, %L)', fr, make_date(y, 6, 1))), ' ');
  res := concat(res, 'card_locks_paid:', pg_temp.try(format('select public.admin_mark_paid(%L, %L, 1, ''cash'', null)', fr, pg_temp.due(fr))), ' ');
  perform pg_temp.try(v);
  select count(*) into n from public.subscription_payments where stripe_invoice_id = 'in_b' and method = 'card' and currency = 'EUR';
  res := concat(res, 'card_invoice_twice:', n, ' ');
  perform public.billing_card_sync(fr, 'cus_b', 'sub_b', false, d - interval '1 month', '[]');
  res := concat(res, 'card_date_never_back:', case when pg_temp.due(fr) = d + interval '1 month' then 'ok' else 'BAD' end, ' ');
  perform public.billing_card_sync(fr, 'cus_b', null, false, null, '[]');
  res := concat(res, 'card_ended_keeps_date:', case when pg_temp.due(fr) = d + interval '1 month'
    and (select stripe_subscription_id is null and stripe_customer_id = 'cus_b' from public.subscriptions where studio_id = fr) then 'ok' else 'BAD' end, ' ');

  perform pg_temp.act_as(own, 'aal2');
  execute 'set local role authenticated';
  v := concat(pg_temp.try(format('select public.billing_suspend(%L, now())', a)), pg_temp.try(format('select public.billing_try_reopen(%L)', a)),
    pg_temp.try(format('select public.billing_card_sync(%L, null, null, false, now(), ''[]'')', a)));
  execute 'reset role';
  res := concat(res, 'service_functions_for_owner:', case v when 'denieddenieddenied' then 'denied' else v end, ' ');
  select string_agg(distinct action, '+' order by action) into v from public.admin_log where studio_id = a;
  res := concat(res, 'logged:', v);

  raise exception 'RESULT %', res;
end $$;
