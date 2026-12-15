create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create type studio_status    as enum ('draft','live','suspended');
create type booking_mode     as enum ('request','instant');
create type member_role      as enum ('owner','staff');
create type pricing_kind     as enum ('hourly','block','service');
create type booking_status   as enum ('hold','pending_approval','confirmed','declined','expired',
                                      'cancelled_by_client','cancelled_by_studio','completed');
create type payment_provider as enum ('stripe','cinetpay');
create type payment_status   as enum ('pending','succeeded','failed','expired');
create type refund_status    as enum ('pending','processing','succeeded','failed','manual_required','manual_done');

create table studios (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name                 text not null,
  status               studio_status not null default 'draft',
  country              char(2) not null check (country in ('FR','CI')),
  currency             char(3) not null check (currency in ('EUR','XOF')),
  timezone             text not null,
  locale               text not null default 'fr' check (locale in ('fr','en')),
  logo_path            text,
  primary_color        text not null default '#111111' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color         text not null default '#E11D48' check (accent_color  ~ '^#[0-9a-fA-F]{6}$'),
  contact_email        text,
  contact_phone        text,
  address              text,
  booking_mode         booking_mode not null default 'request',
  deposit_percent      smallint not null default 30 check (deposit_percent between 10 and 100),
  buffer_minutes       smallint not null default 0  check (buffer_minutes between 0 and 240),
  slot_step_minutes    smallint not null default 30 check (slot_step_minutes in (15,30,60)),
  lead_time_minutes    int      not null default 120 check (lead_time_minutes >= 0),
  horizon_days         int      not null default 60  check (horizon_days between 1 and 365),
  hold_minutes         smallint not null default 10  check (hold_minutes between 5 and 30),
  request_expiry_hours smallint not null default 24  check (request_expiry_hours between 1 and 168),
  refund_rule          jsonb not null default
    '{"tiers":[{"hours_before":48,"percent":100},{"hours_before":24,"percent":50},{"hours_before":0,"percent":0}]}',
  onboarding_step      text not null default 'info',
  done_for_you         boolean not null default false,
  went_live_at         timestamptz,
  created_at           timestamptz not null default now()
);

create table studio_domains (
  hostname    text primary key check (hostname = lower(hostname)),
  studio_id   uuid not null references studios(id) on delete cascade,
  verified_at timestamptz,
  created_at  timestamptz not null default now()
);
create index on studio_domains (studio_id);

create table studio_members (
  studio_id  uuid not null references studios(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       member_role not null,
  ics_token  uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  primary key (studio_id, user_id)
);
create index on studio_members (user_id);

create table platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table rooms (
  id          uuid primary key default gen_random_uuid(),
  studio_id   uuid not null references studios(id) on delete cascade,
  name        text not null,
  description text,
  photo_path  text,
  is_active   boolean not null default true,
  sort        smallint not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, studio_id)
);
create index on rooms (studio_id);

create table opening_hours (
  id           uuid primary key default gen_random_uuid(),
  studio_id    uuid not null references studios(id) on delete cascade,
  room_id      uuid,
  weekday      smallint not null check (weekday between 1 and 7),
  start_minute smallint not null check (start_minute between 0 and 1439),
  end_minute   smallint not null check (end_minute > start_minute and end_minute <= 2880),
  foreign key (room_id, studio_id) references rooms (id, studio_id) on delete cascade
);
create index on opening_hours (studio_id);

create table blocked_slots (
  id         uuid primary key default gen_random_uuid(),
  studio_id  uuid not null references studios(id) on delete cascade,
  room_id    uuid,
  during     tstzrange not null check (not isempty(during)),
  reason     text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (room_id, studio_id) references rooms (id, studio_id) on delete cascade
);
create index on blocked_slots using gist (studio_id, during);

create table offerings (
  id               uuid primary key default gen_random_uuid(),
  studio_id        uuid not null references studios(id) on delete cascade,
  room_id          uuid,
  kind             pricing_kind not null,
  name             text not null,
  description      text,
  price_minor      int not null check (price_minor >= 0),
  duration_minutes int,
  min_minutes      int,
  max_minutes      int,
  is_active        boolean not null default true,
  sort             smallint not null default 0,
  check ((kind = 'hourly' and duration_minutes is null) or (kind <> 'hourly' and duration_minutes > 0)),
  foreign key (room_id, studio_id) references rooms (id, studio_id) on delete cascade,
  unique (id, studio_id)
);
create index on offerings (studio_id);

create table addons (
  id          uuid primary key default gen_random_uuid(),
  studio_id   uuid not null references studios(id) on delete cascade,
  name        text not null,
  per_hour    boolean not null default true,
  price_minor int not null check (price_minor >= 0),
  is_active   boolean not null default true,
  unique (id, studio_id)
);
create index on addons (studio_id);

create table bookings (
  id                   uuid primary key default gen_random_uuid(),
  studio_id            uuid not null references studios(id) on delete cascade,
  room_id              uuid not null,
  offering_id          uuid,
  reference            text not null unique
                       default upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  during               tstzrange not null
                       check (not isempty(during) and lower_inc(during) and not upper_inc(during)),
  occupied             tstzrange not null,
  status               booking_status not null,
  source               text not null default 'online' check (source in ('online','manual')),
  guest_name           text not null,
  guest_phone          text not null check (guest_phone ~ '^\+[1-9][0-9]{6,14}$'),
  guest_email          text not null,
  guest_note           text,
  currency             char(3) not null,
  total_minor          int not null check (total_minor >= 0),
  deposit_minor        int not null check (deposit_minor >= 0),
  price_snapshot       jsonb not null,
  refund_rule_snapshot jsonb not null,
  hold_expires_at      timestamptz,
  request_expires_at   timestamptz,
  confirmed_at         timestamptz,
  cancelled_at         timestamptz,
  cancel_reason        text,
  reminder_sent_at     timestamptz,
  created_by           uuid references auth.users(id),
  created_at           timestamptz not null default now(),
  foreign key (room_id, studio_id)     references rooms (id, studio_id),
  foreign key (offering_id, studio_id) references offerings (id, studio_id),
  constraint no_double_booking exclude using gist (
    room_id  with =,
    occupied with &&
  ) where (status in ('hold','pending_approval','confirmed'))
);
create index on bookings (studio_id, lower(during));
create index on bookings (studio_id, guest_phone);
create index bookings_holds    on bookings (hold_expires_at)    where status = 'hold';
create index bookings_requests on bookings (request_expires_at) where status = 'pending_approval';
create index bookings_upcoming on bookings (lower(during))      where status = 'confirmed' and reminder_sent_at is null;

create or replace function bookings_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_buffer int;
begin
  select buffer_minutes into v_buffer from public.studios where id = new.studio_id;
  new.occupied := tstzrange(lower(new.during),
                            upper(new.during) + make_interval(mins => v_buffer), '[)');
  if tg_op = 'INSERT' then
    update public.bookings set status = 'expired'
     where room_id = new.room_id and status = 'hold' and hold_expires_at < now();
  end if;
  return new;
end $$;
create trigger bookings_before_write
  before insert or update of during, room_id on bookings
  for each row execute function bookings_before_write();

create table booking_events (
  id          bigint generated always as identity primary key,
  booking_id  uuid not null references bookings(id) on delete cascade,
  studio_id   uuid not null,
  from_status booking_status,
  to_status   booking_status not null,
  actor       text not null,
  created_at  timestamptz not null default now()
);
create index on booking_events (booking_id);

create or replace function log_booking_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.booking_events (booking_id, studio_id, from_status, to_status, actor)
    values (new.id, new.studio_id,
            case when tg_op = 'UPDATE' then old.status end,
            new.status, coalesce((select auth.uid())::text, 'system'));
  end if;
  return new;
end $$;
create trigger bookings_log after insert or update of status on bookings
  for each row execute function log_booking_status();

create table payment_accounts (
  id                  uuid primary key default gen_random_uuid(),
  studio_id           uuid not null references studios(id) on delete cascade,
  provider            payment_provider not null,
  stripe_account_id   text unique,
  cinetpay_site_id    text,
  cinetpay_secrets_id uuid,
  charges_enabled     boolean not null default false,
  details_submitted   boolean not null default false,
  last_checked_at     timestamptz,
  created_at          timestamptz not null default now(),
  unique (studio_id, provider)
);

create table payments (
  id                  uuid primary key default gen_random_uuid(),
  studio_id           uuid not null references studios(id) on delete cascade,
  booking_id          uuid not null references bookings(id) on delete cascade,
  provider            payment_provider not null,
  status              payment_status not null default 'pending',
  amount_minor        int not null check (amount_minor > 0),
  currency            char(3) not null,
  provider_ref        text not null,
  provider_payment_id text,
  method              text,
  payer_phone         text,
  succeeded_at        timestamptz,
  created_at          timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index on payments (booking_id);

create table refunds (
  id                 uuid primary key default gen_random_uuid(),
  studio_id          uuid not null references studios(id) on delete cascade,
  booking_id         uuid not null references bookings(id) on delete cascade,
  payment_id         uuid not null references payments(id),
  amount_minor       int not null check (amount_minor > 0),
  reason             text not null check (reason in
                       ('client_cancel','studio_cancel','declined','request_expired','late_payment','manual')),
  status             refund_status not null default 'pending',
  provider_refund_id text,
  manual_reference   text,
  handled_by         uuid references auth.users(id),
  handled_at         timestamptz,
  attempts           smallint not null default 0,
  last_error         text,
  created_at         timestamptz not null default now(),
  unique (payment_id, reason)
);
create index refunds_todo on refunds (studio_id, created_at)
  where status in ('pending','failed','manual_required');

create table webhook_events (
  provider     payment_provider not null,
  event_id     text not null,
  payload      jsonb not null,
  received_at  timestamptz not null default now(),
  processed_at timestamptz,
  error        text,
  primary key (provider, event_id)
);

create table lookup_codes (
  id          uuid primary key default gen_random_uuid(),
  studio_id   uuid not null references studios(id) on delete cascade,
  phone       text not null,
  code_hash   text not null,
  expires_at  timestamptz not null,
  attempts    smallint not null default 0,
  consumed_at timestamptz,
  created_at  timestamptz not null default now()
);
create index on lookup_codes (studio_id, phone, created_at desc);

create table email_log (
  id         uuid primary key default gen_random_uuid(),
  studio_id  uuid not null references studios(id) on delete cascade,
  booking_id uuid references bookings(id) on delete cascade,
  kind       text not null,
  to_email   text not null,
  resend_id  text,
  created_at timestamptz not null default now()
);
create unique index email_once on email_log (booking_id, kind) where booking_id is not null;

create table subscriptions (
  studio_id              uuid primary key references studios(id) on delete cascade,
  plan                   text not null default 'standard',
  status                 text not null default 'trialing'
                         check (status in ('trialing','active','past_due','cancelled')),
  billing_provider       text not null check (billing_provider in ('stripe','cinetpay_link','manual')),
  stripe_customer_id     text,
  stripe_subscription_id text unique,
  current_period_end     timestamptz,
  setup_fee_minor        int,
  setup_fee_paid_at      timestamptz,
  updated_at             timestamptz not null default now()
);

