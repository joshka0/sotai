#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
area=tla/expected-principal-writes
run="$area/.run"
if ! mkdir "$area/.run.lock" 2>/dev/null; then echo 'Another expected-principal checker holds the lock'; exit 1; fi
trap 'rmdir "$area/.run.lock"' EXIT
mkdir -p "$run"
jar="$HOME/.cache/folio-tla/1.7.4/tla2tools.jar"
printf '%s  %s\n' 936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88 "$jar" | shasum -a 256 -c --quiet
cp "$area"/*.tla "$run/"
./node_modules/.bin/tsx "$area/binding.ts" values
status=0
for cfg in "$area"/*.cfg "$area"/mutants/*.cfg; do
  name=$(basename "$cfg" .cfg)
  ./node_modules/.bin/tsx "$area/render-config.ts" "$cfg" "$run/$name.cfg"
  module=$(awk '$2 == "Module:" { print $3 }' "$cfg")
  module=${module:-ExpectedPrincipalWrites}
  rc=0
  gtimeout --kill-after=5s 45s java -Xmx768m -XX:ActiveProcessorCount=1 -XX:ParallelGCThreads=1 -cp "$jar" tlc2.TLC -workers 1 -cleanup -metadir "$run/states-$name" -config "$run/$name.cfg" "$run/$module.tla" > "$run/$name.log" 2>&1 || rc=$?
  expected=$(sed -n 's/^\\\* Expected: //p' "$cfg")
  if [ -n "$expected" ]; then
    if [ "$rc" -eq 12 ] && grep -q "$expected" "$run/$name.log" && ! grep -q 'No error has been found' "$run/$name.log"; then
      echo "caught $name ($rc)"
    else echo "MISSED $name ($rc), see $run/$name.log"; status=1; fi
  else
    if [ "$rc" -eq 0 ] && grep -q 'No error has been found' "$run/$name.log"; then
      echo "pass $name"
    else echo "FAIL $name ($rc), see $run/$name.log"; status=1; fi
  fi
  printf '%s\n' "$rc" > "$run/$name.exit"
done
if [ "$status" -ne 0 ]; then exit 1; fi
if [ "${1:-}" = model ]; then echo 'Model only; source binding not checked'; exit 0; fi
./node_modules/.bin/tsx "$area/binding.ts"
