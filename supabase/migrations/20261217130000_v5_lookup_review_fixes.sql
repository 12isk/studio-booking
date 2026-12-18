-- Week 4B review fixes.
-- 1. Lookup codes are issued under a per-(studio, phone) lock, so parallel requests can't all pass the
--    3-per-hour cap (email bombing). Called by the server with the service role only.
create or replace function public.issue_lookup_code(p_id uuid, p_studio uuid, p_phone text, p_hash text, p_expires timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_studio::text || ':' || p_phone));
  if (select count(*) from public.lookup_codes
       where studio_id = p_studio and phone = p_phone and created_at > now() - interval '1 hour') >= 3 then
    return false;
  end if;
  insert into public.lookup_codes (id, studio_id, phone, code_hash, expires_at)
  values (p_id, p_studio, p_phone, p_hash, p_expires);
  return true;
end $$;
revoke all on function public.issue_lookup_code(uuid, uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.issue_lookup_code(uuid, uuid, text, text, timestamptz) to service_role;

-- 2. Delete my data: match logged emails whatever their case (manual bookings keep the case staff typed).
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

  select coalesce(array_agg(distinct lower(guest_email)), '{}') into v_emails from public.bookings
   where studio_id = p_studio and guest_phone = p_phone and guest_email is not null;

  update public.payments p set payer_phone = null
    from public.bookings b
   where p.booking_id = b.id and b.studio_id = p_studio and b.guest_phone = p_phone;
  delete from public.email_log where studio_id = p_studio and lower(to_email) = any (v_emails);
  delete from public.lookup_codes where studio_id = p_studio and phone = p_phone;
  update public.bookings
     set guest_name = 'Client supprimé', guest_phone = null, guest_email = null, guest_note = null
   where studio_id = p_studio and guest_phone = p_phone;
  return 'ok';
end $$;
revoke all on function public.forget_guest(uuid, text) from public, anon, authenticated;
grant execute on function public.forget_guest(uuid, text) to service_role;
