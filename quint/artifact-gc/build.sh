#!/bin/sh
set -eu
node_modules/.bin/tsrs -p tsconfig.node.json --noEmit false --outDir quint/artifact-gc/.build
mkdir -p quint/artifact-gc/.build/db/migrations
cp db/migrations/*.sql quint/artifact-gc/.build/db/migrations/
cp -R server/i18n quint/artifact-gc/.build/server/
cp -R themes quint/artifact-gc/.build/
cp server/indexV2/deriveWorker.ts quint/artifact-gc/.build/server/indexV2/
