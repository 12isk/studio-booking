-- Week 4C review fixes:
-- 1. Return only bookings whose next reminder is actually due, so bookings already reminded at 24 h don't fill
--    the batch and starve newer ones.
-- 2. Return confirmed_at: a reminder counts from confirmation, not from the request.

drop function public.due_reminder_candidates(timestamptz, int);

create function public.due_reminder_candidates(p_now timestamptz, p_limit int)
returns table (id uuid, studio_id uuid, during tstzrange, created_at timestamptz, confirmed_at timestamptz,
               reminder_sent_at timestamptz, reminder_2h_sent_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.studio_id, b.during, b.created_at, b.confirmed_at, b.reminder_sent_at, b.reminder_2h_sent_at
    from public.bookings b
   where b.status = 'confirmed'
     and b.guest_email is not null
     and lower(b.during) > p_now
     and ((b.reminder_sent_at is null and lower(b.during) <= p_now + interval '24 hours')
       or (b.reminder_2h_sent_at is null and lower(b.during) <= p_now + interval '2 hours'))
   order by lower(b.during)
   limit p_limit;
$$;
revoke all on function public.due_reminder_candidates(timestamptz, int) from public, anon, authenticated;
