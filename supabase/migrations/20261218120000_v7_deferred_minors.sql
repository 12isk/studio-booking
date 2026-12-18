-- Deferred review minors (weeks 3, 4A, 4B). Plan: docs/superpowers/plans/2026-12-17-deferred-minors.md

-- 1. Manual payment instructions: check each item, not just the array length (same rules as the Zod schema).
create or replace function public.manual_instructions_valid(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare item jsonb;
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 5 then return false; end if;
  for item in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(item) <> 'object'
       or jsonb_typeof(item->'method') is distinct from 'string'
       or item->>'method' not in ('wave', 'orange_money', 'mtn_momo', 'moov_money', 'bank_transfer', 'cash')
       or jsonb_typeof(item->'number') is distinct from 'string'
       or length(trim(item->>'number')) not between 3 and 40
       or (item ? 'holder' and jsonb_typeof(item->'holder') <> 'null'
           and (jsonb_typeof(item->'holder') <> 'string' or length(trim(item->>'holder')) > 80)) then
      return false;
    end if;
  end loop;
  return true;
end $$;

alter table public.payment_accounts drop constraint manual_needs_instructions;
alter table public.payment_accounts add constraint manual_needs_instructions check (
  provider <> 'manual'
  or (public.manual_instructions_valid(manual_instructions) and hold_minutes between 60 and 2880)
);

-- 2. Refund rules: well-formed tiers, so SQL refund_percent and the TS RefundRule always read a rule the same way.
create or replace function public.refund_rule_valid(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare t jsonb; h numeric; pc numeric;
begin
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'tiers') is distinct from 'array'
     or jsonb_array_length(p->'tiers') = 0 then
    return false;
  end if;
  for t in select * from jsonb_array_elements(p->'tiers') loop
    if jsonb_typeof(t) <> 'object' or jsonb_typeof(t->'hours_before') is distinct from 'number'
       or jsonb_typeof(t->'percent') is distinct from 'number' then
      return false;
    end if;
    h := (t->>'hours_before')::numeric;
    pc := (t->>'percent')::numeric;
    if h < 0 or pc < 0 or pc > 100 or pc <> trunc(pc) then return false; end if;
  end loop;
  return true;
end $$;

alter table public.studios add constraint refund_rule_valid check (public.refund_rule_valid(refund_rule));
-- A snapshot is either a valid rule or carries no tiers at all (then the studio rule applies).
alter table public.bookings add constraint refund_rule_snapshot_valid check (
  not (jsonb_typeof(refund_rule_snapshot) = 'object' and refund_rule_snapshot ? 'tiers')
  or public.refund_rule_valid(refund_rule_snapshot)
);

-- 3. A deposit can't be confirmed once the session started.
create or replace function public.confirm_manual_deposit(p_booking uuid, p_method text, p_reference text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_studio uuid;
  v_start  timestamptz;
  v_pay    uuid;
begin
  select studio_id, lower(during) into v_studio, v_start from public.bookings where id = p_booking for update;
  if v_studio is null or not public.is_member(v_studio) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('wave','orange_money','mtn_momo','moov_money','bank_transfer','cash') then
    raise exception 'bad_method' using errcode = '22023';
  end if;
  if v_start <= now() then
    raise exception 'started' using errcode = '22023';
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

-- 4. Releasing only applies to holds waiting for a manual deposit.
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
  if not exists (select 1 from public.payments where booking_id = p_booking and provider = 'manual') then
    raise exception 'no_manual_payment' using errcode = 'P0002';
  end if;
  update public.bookings set status = 'expired', hold_expires_at = now() where id = p_booking;
  update public.payments set status = 'failed' where booking_id = p_booking and status = 'pending';
end $$;
revoke all on function public.release_manual_hold(uuid) from public, anon;
grant execute on function public.release_manual_hold(uuid) to authenticated;

-- 5. Lookup codes: also at most 10 per phone per hour across all studios. The lock is per phone now.
create or replace function public.issue_lookup_code(p_id uuid, p_studio uuid, p_phone text, p_hash text, p_expires timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('lookup:' || p_phone));
  if (select count(*) from public.lookup_codes
       where studio_id = p_studio and phone = p_phone and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.lookup_codes
          where phone = p_phone and created_at > now() - interval '1 hour') >= 10 then
    return false;
  end if;
  insert into public.lookup_codes (id, studio_id, phone, code_hash, expires_at)
  values (p_id, p_studio, p_phone, p_hash, p_expires);
  return true;
end $$;
revoke all on function public.issue_lookup_code(uuid, uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.issue_lookup_code(uuid, uuid, text, text, timestamptz) to service_role;

-- 6. Delete my data: only bookings that are over (a hold made meanwhile keeps its details), also clears the
--    free-text cancel reason and the refund transfer reference, and names the guest in the studio's language.
create or replace function public.forget_guest(p_studio uuid, p_phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_emails text[]; v_name text; v_ids uuid[];
begin
  perform 1 from public.bookings
   where studio_id = p_studio and guest_phone = p_phone
     and status in ('hold', 'pending_approval', 'confirmed') and upper(during) > now();
  if found then return 'has_upcoming'; end if;

  perform 1 from public.refunds r join public.bookings b on b.id = r.booking_id
   where b.studio_id = p_studio and b.guest_phone = p_phone
     and r.status in ('pending', 'processing', 'failed', 'manual_required');
  if found then return 'refund_open'; end if;

  select case when locale = 'en' then 'Deleted client' else 'Client supprimé' end into v_name
    from public.studios where id = p_studio;

  select coalesce(array_agg(id), '{}') into v_ids from public.bookings
   where studio_id = p_studio and guest_phone = p_phone
     and not (status in ('hold', 'pending_approval', 'confirmed') and upper(during) > now());

  -- Addresses still used by a booking that isn't over keep their log rows (they dedupe its emails).
  select coalesce(array_agg(distinct lower(b.guest_email)), '{}') into v_emails
    from public.bookings b
   where b.id = any (v_ids) and b.guest_email is not null
     and not exists (select 1 from public.bookings o
                      where o.studio_id = p_studio and lower(o.guest_email) = lower(b.guest_email)
                        and o.status in ('hold', 'pending_approval', 'confirmed') and upper(o.during) > now());

  update public.payments set payer_phone = null where booking_id = any (v_ids);
  update public.refunds set manual_reference = null where booking_id = any (v_ids);
  delete from public.email_log where studio_id = p_studio and lower(to_email) = any (v_emails);
  delete from public.lookup_codes where studio_id = p_studio and phone = p_phone;
  update public.bookings
     set guest_name = v_name, guest_phone = null, guest_email = null, guest_note = null, cancel_reason = null
   where id = any (v_ids);
  return 'ok';
end $$;
revoke all on function public.forget_guest(uuid, text) from public, anon, authenticated;
grant execute on function public.forget_guest(uuid, text) to service_role;

-- 7. Webhook events are only needed for idempotency: keep 90 days.
select cron.schedule('purge-webhook-events', '30 3 * * *',
  $cron$delete from public.webhook_events where received_at < now() - interval '90 days'$cron$);
