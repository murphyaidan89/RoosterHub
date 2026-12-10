#!/usr/bin/env bash
# Runs the database permission tests.
#   npm run test:db                       → against local Supabase (npm run db:start first)
#   SUPABASE_DB_URL=postgres://… npm run test:db
#   PLAIN_POSTGRES=1 SUPABASE_DB_URL=…    → a throwaway plain Postgres: loads a Supabase
#                                           stub, the migrations, sign-ins and starting records first
set -euo pipefail
cd "$(dirname "$0")/../.."
DB_URL="${SUPABASE_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"

if [[ "${PLAIN_POSTGRES:-}" == "1" ]]; then
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f db/tests/support/supabase-stub.sql
  for file in db/supabase/migrations/*.sql; do
    psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$file"
  done
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f db/supabase/seed.sql
  npx tsx scripts/seed-records.ts --sql | psql "$DB_URL" -q -v ON_ERROR_STOP=1 >/dev/null
fi

for test in db/tests/*.sql; do
  echo "→ $test"
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$test" 2>&1 | sed -n 's/^psql:.*NOTICE:  /  /p; s/^.*ERROR:  /  ERROR: /p'
  test "${PIPESTATUS[0]}" -eq 0
done
echo "All database permission tests passed."
