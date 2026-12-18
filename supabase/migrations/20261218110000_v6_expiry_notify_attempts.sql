-- Week 4C minors: count failed expired-request emails so a bad address is given up after 3 tries
-- instead of being retried every tick for 48 h (and blocking the oldest-first batch).
alter table public.bookings
  add column expiry_notify_attempts smallint not null default 0 check (expiry_notify_attempts >= 0);
