-- Week 6: self-serve onboarding. Sign-up codes, emailed invitations, studio creation, setup progress.

-- 1. One code = one studio. Read and written only by server code and the functions below.
create table public.signup_codes (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  note       text,
  expires_at timestamptz not null default now() + interval '30 days',
  sends      smallint not null default 0,
  claimed_by uuid references auth.users(id) on delete set null,
  studio_id  uuid references public.studios(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.signup_codes (claimed_by);
create index on public.signup_codes (studio_id);

-- 2. Links sent by email: to sign up with a code, or to join a studio. Only the token's SHA-256 is stored.
create table public.invitations (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('signup','member')),
  studio_id      uuid references public.studios(id) on delete cascade,
  signup_code_id uuid references public.signup_codes(id) on delete cascade,
  email          text not null check (email = lower(email)),
  role           public.member_role,
  token_hash     text not null unique,
  expires_at     timestamptz not null,
  accepted_by    uuid references auth.users(id) on delete set null,
  accepted_at    timestamptz,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint invitations_kind_fields check (
    case kind when 'member' then studio_id is not null and role is not null
              else signup_code_id is not null end)
);
create index on public.invitations (signup_code_id);
create index on public.invitations (accepted_by);
create index on public.invitations (created_by);
-- One pending invitation per person and studio; also covers lookups by studio.
create unique index invitations_one_pending on public.invitations (studio_id, email)
  where kind = 'member' and accepted_at is null;

-- RLS on with no policy, and no grants: the API roles can't reach these tables at all.
alter table public.signup_codes enable row level security;
alter table public.invitations  enable row level security;
revoke all on public.signup_codes, public.invitations from public, anon, authenticated;
grant all on public.signup_codes, public.invitations to service_role;

-- 3. Setup progress. Existing studios keep their step; onboarding_step_at stays null, so they get no reminder.
alter table public.studios
  add column onboarding_step_at   timestamptz,
  add column onboarding_reminders smallint not null default 0,
  alter column onboarding_step set default 'studio',
  add constraint studios_onboarding_step_known check (onboarding_step in
    ('studio','image','salles','tarifs','horaires','regles','paiements','lancer')),
  -- Same list as RESERVED_SLUGS in lib/studio-settings.ts (a test compares them).
  add constraint studios_slug_not_reserved check (slug not in (
    'www','app','api','admin','mail','email','send','resend','smtp','ftp','ns1','ns2','cname','blog','help','aide',
    'support','status','demo','test','staging','dev','docs','assets','static','cdn','auth','login','connexion',
    'inscription','onboarding','paiement','studio','studios'));

-- 4. Codes
create or replace function public.create_signup_code(p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   -- no I, L, O, 0, 1
  v_bytes bytea := extensions.gen_random_bytes(8);
  v_code  text := '';
begin
  for i in 0..7 loop
    v_code := v_code || substr(v_alphabet, 1 + get_byte(v_bytes, i) % length(v_alphabet), 1);
  end loop;
  insert into public.signup_codes (code, note) values (v_code, p_note);
  return v_code;
end $$;

create or replace function public.normalize_signup_code(p_code text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g'));
$$;

create or replace function public.begin_signup(p_code text, p_email text, p_token_hash text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_code public.signup_codes;
begin
  select * into v_code from public.signup_codes
   where code = public.normalize_signup_code(p_code)
     and claimed_by is null and studio_id is null and expires_at > now()
     for update;
  if not found then return 'invalid_code'; end if;
  if v_code.sends >= 5 then return 'too_many'; end if;
  update public.signup_codes set sends = sends + 1 where id = v_code.id;
  insert into public.invitations (kind, signup_code_id, email, token_hash, expires_at)
  values ('signup', v_code.id, lower(trim(p_email)), p_token_hash, now() + interval '24 hours');
  return 'ok';
end $$;

create or replace function public.claim_signup_code(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.signup_codes set claimed_by = v_user
   where code = public.normalize_signup_code(p_code) and studio_id is null
     and (claimed_by = v_user or (claimed_by is null and expires_at > now()));
  if not found then raise exception 'invalid_code'; end if;
end $$;

-- 5. Accepting a link. The caller (server) has checked who p_user is; the email must match the invitation.
create or replace function public.accept_invitation(p_token_hash text, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_inv public.invitations;
begin
  select * into v_inv from public.invitations where token_hash = p_token_hash for update;
  if not found or p_user is null then raise exception 'invite_invalid'; end if;

  if v_inv.accepted_at is not null then
    if v_inv.accepted_by is distinct from p_user then raise exception 'invite_invalid'; end if;
  else
    if v_inv.expires_at <= now() then raise exception 'invite_expired'; end if;
    if not exists (select 1 from auth.users where id = p_user and lower(email) = v_inv.email) then
      raise exception 'invite_other_email';
    end if;
    if v_inv.kind = 'signup' then
      update public.signup_codes set claimed_by = p_user
       where id = v_inv.signup_code_id and (claimed_by = p_user or (claimed_by is null and studio_id is null));
      if not found then raise exception 'code_used'; end if;
    else
      -- Someone who is already in the studio keeps their role.
      insert into public.studio_members (studio_id, user_id, role)
      values (v_inv.studio_id, p_user, v_inv.role)
      on conflict (studio_id, user_id) do nothing;
    end if;
    update public.invitations set accepted_by = p_user, accepted_at = now() where id = v_inv.id;
  end if;

  return jsonb_build_object('kind', v_inv.kind,
    'slug', (select slug from public.studios where id = v_inv.studio_id));
end $$;

-- 6. Creating a studio: all or nothing, so a refused slug leaves the code free.
create or replace function public.create_studio(
  p_name text, p_slug text, p_country text, p_contact_email text, p_contact_phone text, p_address text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_user   uuid := (select auth.uid());
  v_code   uuid;
  v_studio uuid;
  v_slug   text := lower(trim(p_slug));
  v_constraint text;
begin
  if v_user is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select id into v_code from public.signup_codes
   where claimed_by = v_user and studio_id is null
   order by created_at limit 1 for update;
  if not found then raise exception 'no_code'; end if;

  begin
    insert into public.studios (slug, name, country, currency, timezone, booking_mode,
                                contact_email, contact_phone, address, onboarding_step, onboarding_step_at)
    values (v_slug, trim(p_name), p_country,
            case p_country when 'FR' then 'EUR' else 'XOF' end,
            case p_country when 'FR' then 'Europe/Paris' else 'Africa/Abidjan' end,
            case p_country when 'FR' then 'request'::public.booking_mode else 'instant'::public.booking_mode end,
            nullif(trim(p_contact_email), ''), nullif(trim(p_contact_phone), ''), nullif(trim(p_address), ''),
            'image', now())
    returning id into v_studio;
  exception
    when unique_violation then raise exception 'slug_taken';
    when check_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'studios_slug_not_reserved' then raise exception 'slug_reserved'; end if;
      raise;
  end;

  insert into public.studio_members (studio_id, user_id, role) values (v_studio, v_user, 'owner');
  update public.signup_codes set studio_id = v_studio where id = v_code;
  return v_slug;
end $$;

-- 7. Replaces the studio-wide hours; hours of a single room stay. Security invoker: RLS applies too.
create or replace function public.set_opening_hours(p_studio uuid, p_hours jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  if not public.is_owner(p_studio) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_hours) is distinct from 'array' or jsonb_array_length(p_hours) = 0 then
    raise exception 'hours_empty';
  end if;
  perform 1 from public.studios where id = p_studio for update;   -- two saves at once: one after the other
  delete from public.opening_hours where studio_id = p_studio and room_id is null;
  insert into public.opening_hours (studio_id, weekday, start_minute, end_minute)
  select p_studio, h.weekday, h.start_minute, h.end_minute
    from jsonb_to_recordset(p_hours) as h(weekday smallint, start_minute smallint, end_minute smallint);
end $$;

-- 8. The team with its emails, which live in auth.users.
create or replace function public.studio_team(p_studio uuid)
returns table (user_id uuid, email text, role public.member_role, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner(p_studio) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return query
    select m.user_id, u.email::text, m.role, m.created_at
      from public.studio_members m join auth.users u on u.id = m.user_id
     where m.studio_id = p_studio
     order by m.created_at;
end $$;

-- 9. Guards
create or replace function public.studios_owner_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' or public.is_platform_admin() then return new; end if;
  if (old.status = 'suspended' or new.status = 'suspended') and new.status is distinct from old.status then
    raise exception 'suspension_admin_only';
  end if;
  if new.country is distinct from old.country or new.currency is distinct from old.currency
     or new.went_live_at is distinct from old.went_live_at then
    raise exception 'studio_field_admin_only';
  end if;
  -- Guests hold links to a studio that has been online.
  if new.slug is distinct from old.slug and old.went_live_at is not null then
    raise exception 'slug_locked';
  end if;
  return new;
end $$;

-- The calendar shows only active rooms, so hiding a booked one would hide its bookings.
create or replace function public.rooms_hide_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status public.studio_status;
begin
  select status into v_status from public.studios where id = new.studio_id for no key update;
  if exists (select 1 from public.bookings
              where room_id = new.id and status in ('hold','pending_approval','confirmed')
                and upper(during) > now()) then
    raise exception 'room_has_bookings';
  end if;
  if v_status = 'live' and not exists (select 1 from public.rooms
                                        where studio_id = new.studio_id and is_active and id <> new.id) then
    raise exception 'last_room';
  end if;
  return new;
end $$;
create trigger rooms_hide_guard before update on public.rooms
  for each row when (old.is_active and not new.is_active)
  execute function public.rooms_hide_guard();

-- 10. Grants
revoke all on function public.create_signup_code(text)                              from public, anon, authenticated, service_role;
revoke all on function public.normalize_signup_code(text)                           from public, anon, authenticated;
revoke all on function public.begin_signup(text, text, text)                        from public, anon, authenticated;
revoke all on function public.accept_invitation(text, uuid)                         from public, anon, authenticated;
revoke all on function public.claim_signup_code(text)                               from public, anon, authenticated;
revoke all on function public.create_studio(text, text, text, text, text, text)     from public, anon, authenticated;
revoke all on function public.set_opening_hours(uuid, jsonb)                        from public, anon, authenticated;
revoke all on function public.studio_team(uuid)                                     from public, anon, authenticated;
revoke all on function public.studios_owner_guard()                                 from public, anon, authenticated;
revoke all on function public.rooms_hide_guard()                                    from public, anon, authenticated;

grant execute on function public.begin_signup(text, text, text)                     to service_role;
grant execute on function public.accept_invitation(text, uuid)                      to service_role;
grant execute on function public.claim_signup_code(text)                            to authenticated;
grant execute on function public.create_studio(text, text, text, text, text, text)  to authenticated;
grant execute on function public.set_opening_hours(uuid, jsonb)                     to authenticated;
grant execute on function public.studio_team(uuid)                                  to authenticated;
