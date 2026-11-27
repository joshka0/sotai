#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ ! -x node_modules/.bin/vitest || ! -x node_modules/.bin/tsx ]]; then
  npm ci --ignore-scripts --no-audit --no-fund
fi
exec node --import tsx e2e/auth/run.ts
