-- Week 4B: guest booking lookup (emailed code -> 30 min session), guest cancellation with the
-- studio's tiered refund rule, and delete-my-data (anonymize). All functions here are called by the
-- server with the service role only: guests never reach the database directly.

-- 1. Lookup sessions live on the code row that opened them (only the token's SHA-256 is stored).
alter table public.lookup_codes
  add column session_hash text unique,
  add column session_expires_at timestamptz;

-- 2. A 0 % refund is still recorded (amount 0, settled at once) so the forfeit is on file.
alter table public.refunds drop constraint refunds_amount_minor_check;
alter table public.refunds add constraint refunds_amount_minor_check check (amount_minor >= 0);

-- 3. Anonymized bookings have no phone (the E.164 check still applies to non-null values).
alter table public.bookings alter column guest_phone drop not null;

-- 4. Check a code. Wrong codes count; the 5th wrong one locks the row; a right one opens a session.
create or replace function public.verify_lookup_code(p_lookup uuid, p_code_hash text, p_session_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.lookup_codes;
begin
  select * into v from public.lookup_codes where id = p_lookup for update;
  if v.id is null or v.consumed_at is not null or v.expires_at <= now() then return 'expired'; end if;
  if v.attempts >= 5 then return 'locked'; end if;
  if v.code_hash <> p_code_hash then
    update public.lookup_codes set attempts = attempts + 1 where id = p_lookup;
    return case when v.attempts + 1 >= 5 then 'locked' else 'wrong' end;
  end if;
  update public.lookup_codes
     set consumed_at = now(), session_hash = p_session_hash,
         session_expires_at = now() + interval '30 minutes'
   where id = p_lookup;
  return 'ok';
end $$;

-- 5. Percent of the tier with the largest hours_before <= hours left; 0 when none or the rule is malformed.
create or replace function public.refund_percent(p_rule jsonb, p_hours numeric)
returns int language sql immutable set search_path = '' as $$
  select coalesce((
    select (t->>'percent')::int
      from jsonb_array_elements(case when jsonb_typeof(p_rule->'tiers') = 'array' then p_rule->'tiers' else '[]'::jsonb end) t
     where (t->>'hours_before')::numeric <= p_hours
     order by (t->>'hours_before')::numeric desc
     limit 1), 0);
$$;

-- 6. Internal: refund p_percent of the booking's succeeded deposit. 'none' when nothing was paid.
create or replace function public.queue_refund(p_booking uuid, p_reason text, p_percent int)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_pay    public.payments;
  v_amount int;
  v_status public.refund_status;
begin
  select * into v_pay from public.payments
   where booking_id = p_booking and status = 'succeeded'
   order by succeeded_at desc nulls last limit 1;
  if v_pay.id is null then return 'none'; end if;
  v_amount := floor(v_pay.amount_minor * greatest(least(p_percent, 100), 0) / 100.0);
  v_status := case when v_amount = 0 then 'succeeded'::public.refund_status
                   when v_pay.provider = 'manual' then 'manual_required'::public.refund_status
                   else 'pending'::public.refund_status end;
  insert into public.refunds (studio_id, booking_id, payment_id, amount_minor, reason, status, handled_at)
  values (v_pay.studio_id, p_booking, v_pay.id, v_amount, p_reason, v_status,
          case when v_amount = 0 then now() end)
  on conflict (payment_id, reason) do nothing;
  return v_status::text;
end $$;

create or replace function public.queue_full_refund(p_booking uuid, p_reason text)
returns text language sql security definer set search_path = '' as $$
  select public.queue_refund(p_booking, p_reason, 100);
$$;

-- 7. Guest cancels from /mes-reservations. The server passes the studio from the host and the phone
--    from the lookup session; both must match the booking.
create or replace function public.cancel_booking_by_client(p_booking uuid, p_studio uuid, p_phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_b    public.bookings;
  v_rule jsonb;
  v_pct  int;
begin
  select * into v_b from public.bookings
   where id = p_booking and studio_id = p_studio and guest_phone = p_phone
   for update;
  if v_b.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_b.status not in ('pending_approval', 'confirmed') then
    raise exception 'not_cancellable' using errcode = '22023';
  end if;
  if lower(v_b.during) <= now() then raise exception 'started' using errcode = '22023'; end if;

  if v_b.status = 'pending_approval' then
    v_pct := 100;
  else
    v_rule := case when jsonb_typeof(v_b.refund_rule_snapshot->'tiers') = 'array'
                    and jsonb_array_length(v_b.refund_rule_snapshot->'tiers') > 0
                   then v_b.refund_rule_snapshot
                   else (select refund_rule from public.studios where id = v_b.studio_id) end;
    v_pct := public.refund_percent(v_rule, extract(epoch from lower(v_b.during) - now()) / 3600);
  end if;

  update public.bookings
     set status = 'cancelled_by_client', cancelled_at = now(), request_expires_at = null
   where id = p_booking;
  return public.queue_refund(p_booking, 'client_cancel', v_pct);
end $$;

-- 8. Delete my data: anonymize this phone's bookings at this studio once nothing is pending.
create or replace function public.forget_guest(p_studio uuid, p_phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_emails text[];
begin
  perform 1 from public.bookings
   where studio_id = p_studio and guest_phone = p_phone
     and status in ('hold', 'pending_approval', 'confirmed') and upper(during) > now();
  if found then return 'has_upcoming'; end if;

  perform 1 from public.refunds r join public.bookings b on b.id = r.booking_id
   where b.studio_id = p_studio and b.guest_phone = p_phone
     and r.status in ('pending', 'processing', 'failed', 'manual_required');
  if found then return 'refund_open'; end if;

  select coalesce(array_agg(distinct guest_email), '{}') into v_emails from public.bookings
   where studio_id = p_studio and guest_phone = p_phone and guest_email is not null;

  update public.payments p set payer_phone = null
    from public.bookings b
   where p.booking_id = b.id and b.studio_id = p_studio and b.guest_phone = p_phone;
  delete from public.email_log where studio_id = p_studio and to_email = any (v_emails);
  delete from public.lookup_codes where studio_id = p_studio and phone = p_phone;
  update public.bookings
     set guest_name = 'Client supprimé', guest_phone = null, guest_email = null, guest_note = null
   where studio_id = p_studio and guest_phone = p_phone;
  return 'ok';
end $$;

revoke all on function public.verify_lookup_code(uuid, text, text) from public, anon, authenticated;
revoke all on function public.refund_percent(jsonb, numeric) from public, anon, authenticated;
revoke all on function public.queue_refund(uuid, text, int) from public, anon, authenticated;
revoke all on function public.queue_full_refund(uuid, text) from public, anon, authenticated;
revoke all on function public.cancel_booking_by_client(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.forget_guest(uuid, text) from public, anon, authenticated;
grant execute on function public.verify_lookup_code(uuid, text, text) to service_role;
grant execute on function public.refund_percent(jsonb, numeric) to service_role;
grant execute on function public.cancel_booking_by_client(uuid, uuid, text) to service_role;
grant execute on function public.forget_guest(uuid, text) to service_role;
