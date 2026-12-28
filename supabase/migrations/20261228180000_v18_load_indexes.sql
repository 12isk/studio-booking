-- Indexes chosen from query plans on 200,000 fake bookings (supabase/load/). Additive only.

-- Free slots (busy_ranges) and the staff calendar: one studio's active bookings.
-- Under RLS, Postgres can't use && inside an index (it isn't leakproof), so for staff the gain comes from
-- "studio + active only": is_member() then runs on a studio's active bookings instead of its whole history.
create index bookings_active_by_studio on public.bookings using gist (studio_id, occupied)
  where status in ('hold', 'pending_approval', 'confirmed');

-- The deposits badge on every dashboard page, and the /acomptes queue: they read the whole payments table before.
create index payments_studio_created on public.payments (studio_id, created_at);

-- Booking page, cancellation emails and the personal data clean-up look refunds up by booking.
create index refunds_booking on public.refunds (booking_id);

-- Hold limit: "this phone OR this email". Without an index on the email, the OR made Postgres read the studio's whole history.
create index bookings_studio_email on public.bookings (studio_id, guest_email);
