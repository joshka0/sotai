#!/usr/bin/env bash
# Disposable PostgreSQL for the independent route and socket tests. No release stack.
set -euo pipefail
cd "$(dirname "$0")/../.."
receipt="artifacts/expected-principal-tests"
mkdir -p "$receipt"
label=${EXPECTED_PRINCIPAL_RUN_LABEL:-server}
case "$label" in *[!a-zA-Z0-9-]*|'') echo 'Invalid receipt label'; exit 2 ;; esac
run_timeout=${EXPECTED_PRINCIPAL_RUN_TIMEOUT:-120}
container="expected-principal-tests-pg-$$"
created=0
cleanup() { if [ "$created" -eq 1 ]; then docker rm -fv "$container" > "$receipt/$label-postgres-cleanup.log" 2>&1; fi; }
trap cleanup EXIT
# Fixed disposable credentials are fixture data, never operator credentials.
docker run -d --name "$container" -e POSTGRES_USER=principal_test -e POSTGRES_PASSWORD=principal_test -e POSTGRES_DB=principal_test -p 127.0.0.1::5432 postgres:17 > "$receipt/$label-postgres-container.txt"
created=1
docker container inspect --format '{{.Image}}' "$container" > "$receipt/$label-postgres-image.txt"
for attempt in $(seq 1 40); do
  if docker exec "$container" pg_isready -U principal_test -d principal_test > /dev/null 2>&1; then break; fi
  sleep 1
done
port=$(docker port "$container" 5432/tcp | sed 's/.*://')
export DATABASE_URL="postgres://principal_test:principal_test@127.0.0.1:$port/principal_test"
export ASSET_BACKEND=local
export REDIS_URL=''
export SOTAI_SCIM_TOKEN=expected-principal-test-scim
export PUBLIC_URL=http://localhost:3000
rc=0
gtimeout --kill-after=5s "${run_timeout}s" ./node_modules/.bin/vitest run "$@" --maxWorkers=1 --no-file-parallelism --testTimeout=5000 --hookTimeout=60000 --reporter=verbose --reporter=json --outputFile="$receipt/$label.json" > "$receipt/$label.log" 2>&1 || rc=$?
printf '%s\n' "$rc" > "$receipt/$label.exit"
cat "$receipt/$label.log"
exit "$rc"
