# Load tests, indexes, caching (2026-12-28)

**Why:** know what slows down first as studios join, and fix that, without weakening the no-double-booking rule.
**Not goals:** Vercel's exact limit; a new service such as Redis.

## Approaches
1. Separate free Supabase project (picked): refused, the account already has 2 active free projects.
2. Postgres 17 on this PC for the queries, plus the real app build against a Supabase stand-in (used instead).
3. The live site: ruled out, it could slow or block real bookings.

## Findings and decisions
- **Region.** Functions ran in `iad1` (Washington), the database is in Paris. `vercel.json` now sets `cdg1`.
- **Indexes** (`v18_load_indexes`), 200,000 bookings, 8 connections, average ms:

| Query | Before | After |
|---|---|---|
| Deposits badge (every dashboard page) | 38.1 | 3.9 |
| Calendar week | 28.0 | 4.5 |
| Availability | 5.5 | 1.4 |
| Refunds of a booking | 3.2 | 1.2 |
| Hold limit | 2.4 | 0.6 |

  Inserts did not get measurably slower. Lookup, .ics and cron queries were already fast and did not need an index.
- **RLS and ranges:** `&&` is not leakproof, so under RLS it can't be an index condition. For staff the partial index helps through `studio_id` + active statuses.
- **Caching stays at `"minutes"`.** Next's in-memory cache clears a tag only on the instance that ran the save. A longer life would let other instances show and charge an old price. `use cache: remote` would fix that but costs money and a network trip, for reads that are short once app and database are both in Paris.
- **Left alone:** the other unindexed foreign keys (only used when deleting a user, room or service); `bookings_studio_id_lower_idx` is unused and 10 MB at this size, a candidate to drop later.
- **App:** about 140 requests/s on this PC with no failures up to 200 guests at once; the processor is the limit. Only `busy_ranges` reached the database, so the catalogue cache works.
- **Race:** 40 guests, one slot: 1 wins, 39 refused by the constraint.

## Not covered
Dashboard pages, sign-in, holds and guest lookup through the running app: only their queries were timed.
