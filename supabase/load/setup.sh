#!/usr/bin/env bash
# New database on a throwaway local Postgres: Supabase stand-ins + every migration, then fake data (or the demo seed for the SQL tests).
# Usage: PGHOST=127.0.0.1 PGPORT=55432 PGUSER=postgres supabase/load/setup.sh <new database> [load|demo]
set -euo pipefail
DB=$1; DATA=${2:-load}
[[ "${PGHOST:-}" =~ ^(127\.0\.0\.1|localhost)$ ]] || { echo "PGHOST must be this computer" >&2; exit 1; }
cd "$(dirname "$0")/.."
createdb "$DB" # fails if it exists: never touches an existing database
psql -d "$DB" -qc "alter database \"$DB\" set search_path = \"\$user\", public, extensions" -c "alter database \"$DB\" set timezone = 'UTC'"
export PGDATABASE=$DB PGCLIENTENCODING=UTF8
psql -q -v ON_ERROR_STOP=1 -f load/local-supabase.sql
for f in migrations/*.sql; do
  sed -E '/create extension if not exists (pg_net|pg_cron)/d' "$f" | psql -q -v ON_ERROR_STOP=1 -1 -f - >/dev/null
done
if [ "$DATA" = demo ]; then psql -q -v ON_ERROR_STOP=1 -f seed.sql; else psql -q -f load/seed.sql; fi
echo "$DB is ready ($DATA)"
