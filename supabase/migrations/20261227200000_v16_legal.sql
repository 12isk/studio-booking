-- Legal pages: a studio's registered details, and a limit on how long personal data is kept.

-- 1. Shown on the studio's public legal notice, so the existing read policies are right. The owner writes them
--    (studios_owner_update).
alter table public.studios
  add column legal_name     text,
  add column legal_form     text,
  add column legal_number   text,
  add column legal_address  text,
  add column legal_director text,
  add constraint studios_legal_len check (
    (legal_name     is null or char_length(legal_name)     between 1 and 200) and
    (legal_form     is null or char_length(legal_form)     between 1 and 100) and
    (legal_number   is null or char_length(legal_number)   between 1 and 60) and
    (legal_address  is null or char_length(legal_address)  between 1 and 300) and
    (legal_director is null or char_length(legal_director) between 1 and 120));

-- 2. The delays are the ones the privacy pages give (lib/legal/retention.ts). A guest's details go the way
--    forget_guest() erases them: dates and amounts stay. A refund still open keeps them until it is done.
create function public.purge_personal_data() returns void
language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[];
begin
  select coalesce(array_agg(b.id), '{}') into v_ids
    from public.bookings b
   where upper(b.during) < now() - interval '3 years'
     and (b.guest_phone is not null or b.guest_email is not null or b.guest_note is not null or b.cancel_reason is not null
          or b.guest_name not in ('Client supprimé', 'Deleted client'))
     and not exists (select 1 from public.refunds r where r.booking_id = b.id
                       and r.status in ('pending', 'processing', 'failed', 'manual_required'));

  update public.payments set payer_phone = null where booking_id = any (v_ids) and payer_phone is not null;
  update public.refunds set manual_reference = null where booking_id = any (v_ids) and manual_reference is not null;
  update public.bookings b
     set guest_name = case when s.locale = 'en' then 'Deleted client' else 'Client supprimé' end,
         guest_phone = null, guest_email = null, guest_note = null, cancel_reason = null
    from public.studios s
   where s.id = b.studio_id and b.id = any (v_ids);

  -- The log also stops an email from going twice: keep it while the booking is ahead.
  delete from public.email_log l
   where l.created_at < now() - interval '12 months'
     and not exists (select 1 from public.bookings b where b.id = l.booking_id and upper(b.during) > now());
  delete from public.lookup_codes where created_at < now() - interval '24 hours';
  delete from public.invitations where accepted_at is null and expires_at < now() - interval '30 days';
end $$;
revoke all on function public.purge_personal_data() from public, anon, authenticated;
grant execute on function public.purge_personal_data() to service_role;

select cron.schedule('purge-personal-data', '45 3 * * *', 'select public.purge_personal_data()');
