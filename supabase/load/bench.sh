#!/usr/bin/env bash
# Times the app's hot queries on a database loaded with seed.sql. One query at a time, so they don't slow each other.
# Usage: PGHOST=... PGPORT=... PGUSER=... PGDATABASE=... supabase/load/bench.sh [seconds per query] [connections]
set -euo pipefail
T=${1:-4}; C=${2:-8}
cd "$(dirname "$0")/queries"
[ "$(psql -Atc "select count(*) from public.studios where slug not like 'load-%'")" = 0 ] || { echo "real studios here: refused" >&2; exit 1; }
printf '%-18s %10s %10s %10s\n' query avg_ms p95_ms per_sec
for f in *.sql; do
  tmp=$(mktemp -d)
  out=$(pgbench -n -c "$C" -j 4 -T "$T" -l --log-prefix="$tmp/l" -f "$f")
  avg=$(awk '/latency average/{print $4}' <<<"$out"); tps=$(awk '/^tps/{print $3}' <<<"$out")
  p95=$(cat "$tmp"/l* | awk '{print $3}' | sort -n | awk '{a[NR]=$1} END{printf "%.2f", a[int(NR*.95)+(NR==1)]/1000}')
  printf '%-18s %10.2f %10s %10.0f\n' "${f%.sql}" "$avg" "$p95" "$tps"
  rm -rf "$tmp"
done
