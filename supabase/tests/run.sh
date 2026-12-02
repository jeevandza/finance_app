#!/usr/bin/env bash
# Run migrations and security tests on a scratch local PostgreSQL database.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${1:-vendor_ledger_test}
dropdb --if-exists "$DB"; createdb "$DB"
for f in migrations/*.sql tests/rls_test.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
