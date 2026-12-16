#!/usr/bin/env bash
# 20 guests try to hold the same slot at the same moment. Exactly one insert may succeed.
# Usage: DATABASE_URL=postgres://... supabase/tests/concurrency.sh [studio_id] [room_id]
# Run against a local or branch database, never production: it inserts rows (cleaned up at the end).
set -euo pipefail
N=${N:-20}
STUDIO=${1:-5b0d1e2a-0000-4000-8000-00000000a001}
ROOM=${2:-5b0d1e2a-0000-4000-8000-00000000b001}
SLOT="[2031-01-15 10:00+00,2031-01-15 12:00+00)"
tmp=$(mktemp -d)
cleanup() { psql "$DATABASE_URL" -qAt -c "delete from public.bookings where guest_name like 'Race %' and during = '$SLOT'" >/dev/null || true; rm -rf "$tmp"; }
trap cleanup EXIT
for i in $(seq 1 "$N"); do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qAt -c \
    "insert into public.bookings (studio_id, room_id, during, status, hold_expires_at, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
     values ('$STUDIO', '$ROOM', '$SLOT', 'hold', now() + interval '10 minutes', 'Race $i', '+2250700000$(printf %03d "$i")', 'race$i@example.invalid', 'XOF', 10000, 3000, '{}', '{}')" \
    >"$tmp/$i.out" 2>"$tmp/$i.err" &
done
wait
ok=$(grep -L . "$tmp"/*.err | wc -l || true)
taken=$(grep -l "no_double_booking" "$tmp"/*.err | wc -l || true)
echo "succeeded=$ok rejected_by_constraint=$taken of $N"
[ "$ok" -eq 1 ] && [ "$taken" -eq $((N - 1)) ]
