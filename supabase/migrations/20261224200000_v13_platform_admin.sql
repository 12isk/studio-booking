-- Week 7a: the platform admin (second factor, log, functions) and suspended studios that stay visible.

-- 1. Who is an admin. is_member() and is_owner() trust this function, so every policy follows.
-- The session must be strong: confirmed with the phone code (aal2), or opened with a passkey. Supabase gives a
-- passkey session only aal1, and refuses to add a passkey without the phone code once the account has one. A passkey
-- older than the phone code may have been added with the password alone, so then no passkey counts.
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()))
     and (
       coalesce((select auth.jwt())->>'aal', '') = 'aal2'
       or (
         coalesce((select auth.jwt())->'amr' @> '[{"method":"passkey"}]', false)
         and exists (select 1 from auth.mfa_factors f
                      where f.user_id = (select auth.uid()) and f.status = 'verified')
         and not exists (select 1 from auth.webauthn_credentials w
                          where w.user_id = (select auth.uid())
                            and w.created_at <= (select min(f.created_at) from auth.mfa_factors f
                                                  where f.user_id = (select auth.uid()) and f.status = 'verified'))
       )
     );
$$;

create function public.admin_state() returns text
language sql stable security definer set search_path = '' as $$
  select case when public.is_platform_admin() then 'ok'
              when exists (select 1 from public.platform_admins where user_id = (select auth.uid())) then 'needs_code'
              else 'none' end;
$$;

-- 2. What admins did. Written only by the functions below.
create table public.admin_log (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid references auth.users(id) on delete set null,
  studio_id  uuid references public.studios(id) on delete set null,
  action     text not null check (action in ('visit','suspend','reopen','create_code','cancel_code')),
  detail     text,
  created_at timestamptz not null default now()
);
create index on public.admin_log (studio_id, created_at desc);
create index on public.admin_log (admin_id);
-- RLS on with no policy, and no grants: the API roles can't reach this table at all.
alter table public.admin_log enable row level security;
revoke all on public.admin_log from public, anon, authenticated;
grant all on public.admin_log to service_role;

create function public.admin_check() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
end $$;

-- 3. Reads
create function public.admin_studios()
returns table (id uuid, slug text, name text, status public.studio_status, country text, created_at timestamptz,
               went_live_at timestamptz, onboarding_step text, onboarding_step_at timestamptz, done_for_you boolean,
               contact_email text, owner_emails text[], last_booking_at timestamptz, upcoming int, overdue_refunds int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return query
    select s.id, s.slug, s.name, s.status, s.country::text, s.created_at, s.went_live_at, s.onboarding_step,
           s.onboarding_step_at, s.done_for_you, s.contact_email,
           array(select u.email::text from public.studio_members m join auth.users u on u.id = m.user_id
                  where m.studio_id = s.id and m.role = 'owner' order by m.created_at),
           (select max(b.created_at) from public.bookings b
             where b.studio_id = s.id and b.status not in ('hold','expired')),
           (select count(*)::int from public.bookings b
             where b.studio_id = s.id and b.status in ('pending_approval','confirmed') and lower(b.during) > now()),
           (select count(*)::int from public.refunds r
             where r.studio_id = s.id and r.status in ('manual_required','failed') and r.amount_minor > 0
               and r.created_at < now() - interval '72 hours')
      from public.studios s
     order by s.name;
end $$;

create function public.admin_log_entries(p_studio uuid)
returns table (action text, detail text, admin_email text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return query
    select l.action, l.detail, u.email::text, l.created_at
      from public.admin_log l left join auth.users u on u.id = l.admin_id
     where l.studio_id = p_studio
     order by l.created_at desc limit 50;
end $$;

create function public.admin_codes()
returns table (id uuid, code text, note text, created_at timestamptz, expires_at timestamptz, claimed boolean, studio_slug text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return query
    select c.id, c.code, c.note, c.created_at, c.expires_at, c.claimed_by is not null, s.slug
      from public.signup_codes c left join public.studios s on s.id = c.studio_id
     order by c.created_at desc limit 100;
end $$;

-- 4. Actions, each with its line in the log
create function public.admin_note_visit(p_studio uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  -- Two pages opened at once write one line.
  perform pg_advisory_xact_lock(hashtextextended('admin_visit:' || (select auth.uid())::text || p_studio::text, 0));
  if not exists (select 1 from public.admin_log
                  where admin_id = (select auth.uid()) and studio_id = p_studio and action = 'visit'
                    and created_at > now() - interval '1 hour') then
    insert into public.admin_log (admin_id, studio_id, action) values ((select auth.uid()), p_studio, 'visit');
  end if;
end $$;

create function public.admin_suspend_studio(p_studio uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required'; end if;
  update public.studios set status = 'suspended' where id = p_studio and status = 'live';
  if not found then raise exception 'not_live'; end if;
  insert into public.admin_log (admin_id, studio_id, action, detail)
  values ((select auth.uid()), p_studio, 'suspend', trim(p_reason));
end $$;

-- studios_go_live_guard still checks that the studio can take bookings and money.
create function public.admin_reopen_studio(p_studio uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  update public.studios set status = 'live' where id = p_studio and status = 'suspended';
  if not found then raise exception 'not_suspended'; end if;
  insert into public.admin_log (admin_id, studio_id, action) values ((select auth.uid()), p_studio, 'reopen');
end $$;

create function public.admin_create_code(p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_note text := nullif(trim(p_note), ''); v_code text;
begin
  perform public.admin_check();
  v_code := public.create_signup_code(v_note);
  insert into public.admin_log (admin_id, action, detail) values ((select auth.uid()), 'create_code', v_note);
  return v_code;
end $$;

-- The code and the links already emailed for it stop working. Nothing is deleted.
create function public.admin_cancel_code(p_code uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.signup_codes;
begin
  perform public.admin_check();
  select * into v from public.signup_codes where id = p_code for update;
  if not found then raise exception 'code_not_found'; end if;
  if v.claimed_by is not null or v.studio_id is not null then raise exception 'code_used'; end if;
  update public.signup_codes set expires_at = least(expires_at, now()) where id = p_code;
  update public.invitations set expires_at = least(expires_at, now())
   where signup_code_id = p_code and accepted_at is null;
  insert into public.admin_log (admin_id, action, detail) values ((select auth.uid()), 'cancel_code', v.note);
end $$;

-- 5. A suspended studio keeps its public page, so guests can still find and cancel their bookings.
-- studio_is_live() stays as it is: busy_ranges() returns nothing for a suspended studio.
create function public.studio_is_public(p_studio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studios
                  where id = p_studio and (status = 'live' or (status = 'suspended' and went_live_at is not null)));
$$;

alter policy studios_public_read       on public.studios
  using (status = 'live' or (status = 'suspended' and went_live_at is not null));
alter policy rooms_public_read         on public.rooms         using (public.studio_is_public(studio_id));
alter policy opening_hours_public_read on public.opening_hours using (public.studio_is_public(studio_id));
alter policy offerings_public_read     on public.offerings     using (public.studio_is_public(studio_id));
alter policy addons_public_read        on public.addons        using (public.studio_is_public(studio_id));

-- No new online booking, whoever inserts it: guests' pages are cached for minutes. The row lock makes a suspension
-- and a hold wait for each other. Manual bookings and payments under way are not affected.
create function public.bookings_studio_open() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status public.studio_status;
begin
  select status into v_status from public.studios where id = new.studio_id for share;
  if v_status = 'suspended' then raise exception 'studio_closed'; end if;
  return new;
end $$;
create trigger bookings_studio_open before insert on public.bookings
  for each row when (new.source = 'online') execute function public.bookings_studio_open();

-- 6. Grants
revoke all on function public.admin_check()                     from public, anon, authenticated;
revoke all on function public.bookings_studio_open()            from public, anon, authenticated;
revoke all on function public.admin_state()                     from public, anon;
revoke all on function public.admin_studios()                   from public, anon;
revoke all on function public.admin_log_entries(uuid)           from public, anon;
revoke all on function public.admin_codes()                     from public, anon;
revoke all on function public.admin_note_visit(uuid)            from public, anon;
revoke all on function public.admin_suspend_studio(uuid, text)  from public, anon;
revoke all on function public.admin_reopen_studio(uuid)         from public, anon;
revoke all on function public.admin_create_code(text)           from public, anon;
revoke all on function public.admin_cancel_code(uuid)           from public, anon;
revoke all on function public.studio_is_public(uuid)            from public;

grant execute on function public.admin_state()                    to authenticated;
grant execute on function public.admin_studios()                  to authenticated;
grant execute on function public.admin_log_entries(uuid)          to authenticated;
grant execute on function public.admin_codes()                    to authenticated;
grant execute on function public.admin_note_visit(uuid)           to authenticated;
grant execute on function public.admin_suspend_studio(uuid, text) to authenticated;
grant execute on function public.admin_reopen_studio(uuid)        to authenticated;
grant execute on function public.admin_create_code(text)          to authenticated;
grant execute on function public.admin_cancel_code(uuid)          to authenticated;
grant execute on function public.studio_is_public(uuid)           to anon, authenticated;
