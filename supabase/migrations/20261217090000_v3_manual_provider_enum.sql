-- Week 3: deposits paid straight to the studio (Wave, Orange Money, ...) and confirmed by staff.
-- Own file: a new enum value can't be used in the transaction that adds it.
alter type public.payment_provider add value if not exists 'manual';
