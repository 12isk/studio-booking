# Load tests

Never against the live site or database: the scripts refuse anything but this computer or a database with only `load-` studios.

**Database** (needs Postgres 17 binaries; about 1 minute for setup, 30 s per run):

```bash
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=postgres
initdb -D /some/empty/folder -U postgres -A trust -E UTF8 --locale=C
pg_ctl -D /some/empty/folder -o "-p 55432" -w start
supabase/load/setup.sh booking          # 200 studios, 200,000 bookings
PGDATABASE=booking supabase/load/bench.sh 3 8
```

`setup.sh <name> demo` gives a database for `supabase/tests/*.sql` instead.
Same-slot race: `supabase/tests/concurrency.sh <studio id> <room id>` with `N=40`.

**App** (production build, Supabase replaced by `scripts/load-stub.mjs`):

```bash
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55480 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=stub SUPABASE_SECRET_KEY=stub
export NEXT_PUBLIC_ROOT_DOMAIN=localhost NEXT_PUBLIC_APP_URL=http://localhost:3100
node scripts/load-stub.mjs 55480 5 &    # 5 ms per database request
npm run build && npx next start -p 3100 &
node scripts/load-http.mjs 3100 4 10,50,200
```

The app and the test share one processor, so compare runs with each other; this is not Vercel's limit.
Not covered: dashboard pages, sign-in, holds and guest lookup through the app (their queries are in `queries/`).
