-- Week 4C: calendar feed token regeneration, 2 h reminders, expired-request email, studio digest bookkeeping.

alter table public.bookings
  add column reminder_2h_sent_at timestamptz,
  add column expiry_notified_at  timestamptz;

alter table public.studios
  add column digest_sent_on date;

create index bookings_upcoming_2h on public.bookings (lower(during))
  where status = 'confirmed' and reminder_2h_sent_at is null;
create index bookings_expired_unnotified on public.bookings (cancelled_at)
  where status = 'declined' and expiry_notified_at is null;

-- A member replaces their own calendar link (staff can't write studio_members under RLS).
create or replace function public.regenerate_ics_token(p_studio uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_token uuid;
begin
  update public.studio_members
     set ics_token = gen_random_uuid()
   where studio_id = p_studio and user_id = (select auth.uid())
  returning ics_token into v_token;
  if v_token is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return v_token;
end $$;
revoke all on function public.regenerate_ics_token(uuid) from public, anon;
grant execute on function public.regenerate_ics_token(uuid) to authenticated;

-- Confirmed bookings starting within 24 h of p_now that still miss a reminder (server, service role).
create or replace function public.due_reminder_candidates(p_now timestamptz, p_limit int)
returns table (id uuid, studio_id uuid, during tstzrange, created_at timestamptz,
               reminder_sent_at timestamptz, reminder_2h_sent_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.studio_id, b.during, b.created_at, b.reminder_sent_at, b.reminder_2h_sent_at
    from public.bookings b
   where b.status = 'confirmed'
     and b.guest_email is not null
     and (b.reminder_sent_at is null or b.reminder_2h_sent_at is null)
     and lower(b.during) > p_now
     and lower(b.during) <= p_now + interval '24 hours'
   order by lower(b.during)
   limit p_limit;
$$;
revoke all on function public.due_reminder_candidates(timestamptz, int) from public, anon, authenticated;
