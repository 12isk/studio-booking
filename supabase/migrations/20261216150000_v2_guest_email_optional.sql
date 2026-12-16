-- Manual bookings taken by phone may have no email. Online bookings still require one (validated in the app).
alter table public.bookings alter column guest_email drop not null;
alter table public.bookings add constraint bookings_guest_email_not_blank check (guest_email is null or guest_email <> '');
-- Guest-side throttling looks up active holds by phone and email.
create index if not exists bookings_active_holds_by_guest on public.bookings (studio_id, guest_phone) where status = 'hold';
