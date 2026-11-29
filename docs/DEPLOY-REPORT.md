# Deploy packaging report

Date: 2026-10-25 (Europe/Tallinn).
Branch: `feat/deploy-packaging`. Application base: `e003438f5168b91bc1386e1fe6ab48376f2520ae`.
No server behavior, gate source, deployment or remote ref was changed. No agents were delegated work.

## Result

The image built. Both asset backends passed the deployment smoke. The unchanged
sign-in gate passed all 67 cases; item 14 passed. All three runs removed their
containers, networks, volumes and local test data.

| Check | Command | Exit | Result |
|---|---|---:|---|
| TypeScript | `npm run typecheck` | 0 | Both existing `tsrs` checks pass |
| Image build | `docker build --progress=plain -t folio:deploy-packaging-e003438 .` | 0 | Includes `npm run build` and the offline Cursor SDK native check |
| Local assets | `zsh /tmp/folio-deploy-local.zsh` (below) | 0 | All eight smoke steps pass; two content rows and two asset rows |
| S3 assets | `zsh /tmp/folio-deploy-s3.zsh` (below) | 0 | Same eight steps pass; two content rows, two asset rows and two MinIO objects |
| Sign-in | `node --import tsx e2e/auth/run.ts --maxWorkers 2` | 0 | 67/67, no skips; item 14 is 1/1 PASS |
| Compose and YAML | `zsh /tmp/folio-deploy-validate.zsh` (below) | 0 | Seven Compose configurations; four other YAML kits; Dokploy JSON |
| Helm S3 | Same Helm command below, with `-f deploy/chart/folio/examples/values-s3.yaml` | 0 | S3 settings and Secret references render |
| Caddy | `docker run --rm -e FOLIO_DOMAIN=localhost -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile` | 0 | Valid configuration; no public certificate was requested |
| Script syntax | `node --check deploy/smoke.mjs` and `/bin/bash -n deploy/vps/install.sh` | 0 each | Both parse |
| Diff whitespace | `git diff --check` | 0 | No errors |

Built image: `folio:deploy-packaging-e003438`.
Image ID: `sha256:bd7c90462d015c76a31942fcd1feb501fd23a4faa8f60dc37fa08bbc543f75d0`.
Architecture tested: `linux/arm64`. This is the one built image tag retained.
The tag names the application base; the file hashes below bind the packaging.

The image's SDK check passes. It reports that the optional SDK sandbox cannot
load `__res_init`; Folio does not use that sandbox. No paid assistant run was
made. Vite reports its existing large-chunk warning. These were not build failures.

## Changes

- Remove the Git package from the runtime. Keep Chromium, fonts, tini and the
  libraries that load the Cursor SDK. Start through `node --import tsx`.
- Run both image dependency installs through Socket Firewall. The firewall and
  dependency-install tools stay in build stages, outside the final runtime.
- Restore two missing bundled Tailwind WASM records in `package-lock.json`.
  No existing package version changed.
- Pass `ASSET_BACKEND`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`
  and `S3_SECRET_KEY` through Compose. Keep local assets on `/app/data` volumes.
- Keep Postgres and Redis in every kit. Fly now requires Redis. Helm selects
  `folio.assetBackend` and has a complete S3 environment/Secret example.
- Make development MinIO optional through profile `s3`. Use the available
  Chainguard image. Create the bucket through its console before source use.
- Declare both volumes missing from the Coolify catalog Compose file. Remove
  Dokploy's obsolete Compose version field.
- Keep the Caddy routing unchanged: it forwards HTTP and WebSockets and has no
  storage dependency. Its configuration validates in a real container.
- Update all kit descriptions, both environment examples, README, INSTALL,
  FEATURES, LIMITATIONS, AGENTS, HANDOFF and CHANGELOG. Remove data-store Git,
  disk scan, vault, light-footprint and canvas-page claims. Source checkout
  commands and Mermaid/graph drawing areas remain; they are retained features.
- Correct obsolete Helm bootstrap instructions to use the configured email
  and the current sign-up screen. The VPS installer carries the bootstrap email
  into `.env` and explains how to set it before sign-up.
- Document Postgres plus asset-store backups, immutable blob retention,
  capability attachment URLs, one server instance and explicit S3 mappings.
  Current share links are documented as read-only.

## Smoke changes

No removed feature was tested by the original smoke. No original check was
removed. The script still checks health, first-account creation and its session
cookie, space creation, page write/read and a WebSocket upgrade plus data frame.

1. Require Node 24+, matching the app's runtime floor.
2. Replace a substring search of the whole page response with exact Markdown equality.
3. Upload a generated attachment. Check HTTP 201, its SHA-256, size, capability
   URL response and byte-for-byte download.
4. Upload a generated PDF file page. Check HTTP 201, authenticated byte-for-byte
   download and denial without a session. This checks storage, not PDF rendering.
5. Export the text page to PDF. Check HTTP 200, PDF content type, signature and
   non-empty output. This exercises Chromium in the built container.

Both runs printed these receipts:

```text
- health: ok
- first account created and signed in
- space created: smoke-test
- page written and read back
- attachment uploaded and read back byte for byte
- binary page uploaded, read back byte for byte and denied without a session
- Chromium PDF export returned a PDF
- WebSocket (real-time editing): connected, data received
All checks passed.
```

The local run checks that `/app/data/assets` exists. The S3 run checks that it
was not created, then lists the bucket and requires exactly two objects. Both
check that `git` is absent and `/app/data/repos` was not created. No real
credentials were used. Random local credentials existed only in process and
container environments; no credential file was written.

## Sign-in item 14

Item 14 is PASS: configured-tenant SSO provisions the user once, includes the
expected everyone membership, and grants no administrator rights.

Evidence: [gate report](../e2e/auth/report.md),
[case results](../e2e/auth/artifacts/results.json),
[run metadata and source hashes](../e2e/auth/artifacts/run.json),
[redacted server log](../e2e/auth/artifacts/server.txt).

The command above is the exact invocation. The runner does not forward CLI
arguments to Vitest; its unchanged config uses one worker and serial files.
The generated report prints its fixed `e2e/auth/run.sh` label. The actual
invocation here was the requested `node --import tsx` command. Every gate-file
hash matches both the run metadata and the base commit. The feature note's
item-14 wait was updated to PASS.

## Failures diagnosed before the passing runs

| Command or check | Exit | Cause and disposition |
|---|---:|---|
| `sfw npm ci --no-audit --no-fund` (initial and first retry) | 1 | Incomplete bundled WASM records in the existing lockfile |
| `sfw npm install --package-lock-only --ignore-scripts --no-audit --no-fund` | 0 | Did not repair the incomplete bundled records on macOS |
| First two image builds | 1 each | Linux npm also needed the bundled `@emnapi/core` and `@emnapi/runtime` records |
| `sfw npm install --no-audit --no-fund` | 0 | Installed host dependencies; its extra hoisted record alone did not fix Linux |
| First Compose validation | 1 | Coolify catalog referenced undeclared volumes; declarations added |
| Docker Hub MinIO/client manifest checks | 1 | Registry denied access |
| Quay MinIO release manifest check | 1 | No such manifest |
| Chainguard `/usr/bin/curl --version` probe | 127 | The image has no curl; the smoke uses the S3 API for readiness and bucket creation |

After two build failures, the premise was checked directly: npm 10 in the Linux
build stage regenerated the two bundled records. Only those records were copied
into the repository lockfile. Existing records and versions were preserved.
`sfw npm ci --dry-run --ignore-scripts --no-audit --no-fund` then passed on both
macOS and Linux (exit 0), followed by the real image installs. No install bypass
or gate weakening was used.

## Platform limits

No cloud kit, published marketplace template or registry release was deployed
or updated. All platform examples need an image built from the content-store
release. The local checks do not prove HTTPS with public DNS, browser rendering,
x86_64 execution, backup restoration or a paid assistant request.

Railway's current buckets require virtual-hosted URLs, while `server/assets.ts`
forces path-style requests. Its kit therefore retains persistent local assets
and documents the S3 mapping and incompatibility. Native Railway bucket support
needs an application change outside this brief; no fallback or new server env
variable was added. [Railway bucket documentation](https://docs.railway.com/storage-buckets).

DigitalOcean and Fly document mappings for their object stores. Those mappings
were checked against [Spaces](https://docs.digitalocean.com/reference/api/spaces/)
and [Tigris](https://fly.io/docs/tigris/), but not deployed. The MinIO run uses
`cgr.dev/chainguard/minio@sha256:0f95aa412a12351a95bb43c3b54b66440eb0aa022bb3f3458942678a489e915b`,
already present before this task. Its `latest` manifest was also readable from
the registry. [Chainguard MinIO documentation](https://edu.chainguard.dev/chainguard/containers/getting-started/web-and-data-services/minio/).

## Reproduce

Run from the task branch root. Use a fresh disposable instance. The smoke
creates its first account. The scripts below generate local credentials,
never print them and remove their stack on exit. Port 4987 must be free.
The image must be built with the command in the result table first.

### `/tmp/folio-deploy-image.yml`

```yaml
services:
  app:
    image: folio:deploy-packaging-e003438
```

### `/tmp/folio-deploy-s3.yml`

```yaml
services:
  minio:
    image: cgr.dev/chainguard/minio@sha256:0f95aa412a12351a95bb43c3b54b66440eb0aa022bb3f3458942678a489e915b
    command: server /data
    environment:
      MINIO_ROOT_USER: ${S3_ACCESS_KEY:?}
      MINIO_ROOT_PASSWORD: ${S3_SECRET_KEY:?}
    volumes:
      - minio-data:/data

volumes:
  minio-data:
```

### `/tmp/folio-deploy-local.zsh`

```sh
#!/bin/zsh
set -eu
export POSTGRES_PASSWORD=$(openssl rand -hex 24)
export FOLIO_SECRET=$(openssl rand -hex 32)
export FOLIO_BOOTSTRAP_ADMIN_EMAIL=admin@example.com
export ASSET_BACKEND=local FOLIO_BIND=127.0.0.1 FOLIO_PORT=4987 PUBLIC_URL=http://127.0.0.1:4987
compose=(docker compose -p folio-deploy-local -f docker-compose.yml -f /tmp/folio-deploy-image.yml)
trap '"${compose[@]}" down --volumes --remove-orphans' EXIT
"${compose[@]}" up -d --no-build --wait --wait-timeout 180
node deploy/smoke.mjs "$PUBLIC_URL" "$FOLIO_BOOTSTRAP_ADMIN_EMAIL"
"${compose[@]}" exec -T app sh -c 'test ! -e /app/data/repos && ! command -v git && test -d /app/data/assets'
"${compose[@]}" exec -T postgres psql -U folio -d folio -Atc 'SELECT count(*) FROM page_content; SELECT count(*) FROM assets;'
```

### `/tmp/folio-deploy-s3.zsh`

```sh
#!/bin/zsh
set -eu
export POSTGRES_PASSWORD=$(openssl rand -hex 24)
export FOLIO_SECRET=$(openssl rand -hex 32)
export S3_ACCESS_KEY=$(openssl rand -hex 16)
export S3_SECRET_KEY=$(openssl rand -hex 32)
export FOLIO_BOOTSTRAP_ADMIN_EMAIL=admin@example.com
export ASSET_BACKEND=s3 S3_ENDPOINT=http://minio:9000 S3_REGION=us-east-1 S3_BUCKET=folio-smoke
export FOLIO_BIND=127.0.0.1 FOLIO_PORT=4987 PUBLIC_URL=http://127.0.0.1:4987
compose=(docker compose -p folio-deploy-s3 -f docker-compose.yml -f /tmp/folio-deploy-image.yml -f /tmp/folio-deploy-s3.yml)
trap '"${compose[@]}" down --volumes --remove-orphans' EXIT
"${compose[@]}" up -d --no-build --wait --wait-timeout 120 postgres redis minio
"${compose[@]}" run --rm --no-deps --entrypoint node app --input-type=module -e '
import {S3Client, CreateBucketCommand} from "@aws-sdk/client-s3";
const client = new S3Client({endpoint:process.env.S3_ENDPOINT,region:process.env.S3_REGION,forcePathStyle:true,credentials:{accessKeyId:process.env.S3_ACCESS_KEY,secretAccessKey:process.env.S3_SECRET_KEY}});
await client.send(new CreateBucketCommand({Bucket:process.env.S3_BUCKET}));
console.log("Private smoke bucket created");'
"${compose[@]}" up -d --no-build --wait --wait-timeout 180 app
node deploy/smoke.mjs "$PUBLIC_URL" "$FOLIO_BOOTSTRAP_ADMIN_EMAIL"
"${compose[@]}" exec -T app sh -c 'test ! -e /app/data/repos && ! command -v git && test ! -e /app/data/assets'
"${compose[@]}" exec -T postgres psql -U folio -d folio -Atc 'SELECT count(*) FROM page_content; SELECT count(*) FROM assets;'
"${compose[@]}" exec -T app node --input-type=module -e '
import {S3Client, ListObjectsV2Command} from "@aws-sdk/client-s3";
const client = new S3Client({endpoint:process.env.S3_ENDPOINT,region:process.env.S3_REGION,forcePathStyle:true,credentials:{accessKeyId:process.env.S3_ACCESS_KEY,secretAccessKey:process.env.S3_SECRET_KEY}});
const result = await client.send(new ListObjectsV2Command({Bucket:process.env.S3_BUCKET}));
if(result.KeyCount !== 2) throw new Error("expected two stored blobs");
console.log("S3 object count:",result.KeyCount);'
```

### `/tmp/folio-deploy-validate.zsh`

```sh
#!/bin/zsh
set -eu
export POSTGRES_PASSWORD=validation-only PUBLIC_URL=http://localhost:4987 FOLIO_SECRET=validation-only-value-at-least-32-characters
export SERVICE_PASSWORD_POSTGRES=validation-only SERVICE_PASSWORD_64_FOLIOSECRET=validation-only-value-at-least-32-characters SERVICE_URL_FOLIO=http://localhost:4987
export FOLIO_BOOTSTRAP_ADMIN_EMAIL=admin@example.com ENTRA_TENANT_ID='' ENTRA_CLIENT_ID='' ENTRA_CLIENT_SECRET='' CURSOR_API_KEY=''
for file in docker-compose.yml docker-compose.dev.yml deploy/vps/docker-compose.yml deploy/portainer/stack.yml deploy/dokploy/docker-compose.yml deploy/coolify/docker-compose.yaml deploy/coolify/catalog/folio.yaml; do
 docker compose -f "$file" config -q
 print "PASS $file"
done
helm template folio deploy/chart/folio --set image.repository=folio --set image.digest=sha256:0000000000000000000000000000000000000000000000000000000000000000 --set postgres.image.digest=sha256:0000000000000000000000000000000000000000000000000000000000000000 --set redis.image.digest=sha256:0000000000000000000000000000000000000000000000000000000000000000 --set publicUrl=http://localhost:4987 > /tmp/folio-deploy-chart.yaml
print 'PASS Helm local render'
node --input-type=module <<'JS'
import fs from 'node:fs';
import YAML from 'js-yaml';
for (const file of ['render.yaml', 'deploy/caprover/folio.yml', 'deploy/easypanel/meta.yaml', 'deploy/digitalocean/cloud-init.yaml']) {
 YAML.load(fs.readFileSync(file, 'utf8')); console.log('PASS YAML', file);
}
for (const file of ['deploy/dokploy/meta.json']) JSON.parse(fs.readFileSync(file, 'utf8'));
JS
```

## File binding

| File | SHA-256 |
|---|---|
| `Dockerfile` | `e6824b88f2c6e2d1f46ba3f3d12d44f66fd41e45c9eb809847e727d236a4eec2` |
| `package-lock.json` | `aa50218600a80ef4c10d378679db14c8e4638fc92ed5913797bc2774089b08f2` |
| `docker-compose.yml` | `0cb3687b2fea3111ec4f69372e23b3481f9817a1ac08c0f75570883942314062` |
| `docker-compose.dev.yml` | `3653412eedfb4dcabe57e93ab34b511f8ba999a5c44013a4b3def733157a3998` |
| `deploy/smoke.mjs` | `f7140e0a6441631868ff027977b5abf7d01450e204067c0d72bd105d5a95f3c2` |

## Cleanup

The local and S3 scripts ran `docker compose down --volumes --remove-orphans`.
The sign-in runner removed its own project and `data/`. Post-run container and
volume queries returned no resources for those three project names.

Removed the temporary package-stage image and the Caddy image pulled for validation:

```sh
docker image rm folio:deploy-packages-e003438 caddy:2-alpine
```

Exit 0. The only new image reference retained is `folio:deploy-packaging-e003438`.
The existing Postgres, Redis, Node and Chainguard MinIO images were left intact.
Shared build caches were reused and not pruned.

The task's `node_modules` and named `/tmp/folio-deploy-*` scratch files were
removed after their commands and results were recorded here. No host `data/`
or `.env` remains. Generated sign-in evidence is committed beside its unchanged
gate. `wt mine` returned no owned worktrees: this checkout was supplied by the
coordinator and was not removed. The unmerged, unpushed branch remains
`feat/deploy-packaging`. No other process or worktree was stopped or removed.
