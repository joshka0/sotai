# Deploying Sotai

Sotai needs four things from a host: a **long-running process**, **PostgreSQL**,
**Redis**, and an **asset store** for binary files and attachments
(plus WebSocket connections for real-time editing). Everything here installs
exactly that, from the published image `ghcr.io/joshka0/sotai`
(`linux/amd64` and `linux/arm64`).

| Platform | What you do | Kit | Persistent disk |
|---|---|---|---|
| **Any Linux server (VPS)** | Run one command | [vps/](vps/) | yes |
| **Coolify** | Paste a Compose file  | [coolify/](coolify/) | yes |
| **Railway** | Click a button ([template](https://railway.com/deploy/sotai)) | [railway/](railway/) | yes (volume) |
| **Render** | Click a button (Blueprint) | [render/](render/) and [`render.yaml`](../render.yaml) | paid plans only |
| **DigitalOcean** | Droplet + cloud-init  | [digitalocean/](digitalocean/) | yes (Droplet disk) |
| **Dokploy** | Compose + template files | [dokploy/](dokploy/) | yes |
| **CapRover** | One-Click App YAML | [caprover/](caprover/) | yes |
| **Easypanel** | Template files | [easypanel/](easypanel/) | yes |
| **Portainer** | Paste a stack | [portainer/](portainer/) | yes |
| **Fly.io** | Manual, from `fly.toml` | [fly/](fly/) | yes (volume) |
| **Kubernetes** | Helm chart | [chart/sotai/](chart/sotai/) | yes (PVC) |

Serverless hosting (Vercel, Netlify, Cloudflare Pages, AWS Lambda) cannot run
Sotai: it needs a process that stays alive for WebSocket connections.

## Sizing

Reserve capacity for the app, Postgres, Redis and Chromium during PDF export.
Start with 2 GB of RAM for a small installation and measure your workload.
Size Postgres for text and versions, and the asset store for binary history and
uploads. Purge does not reclaim blobs.

## What every kit sets up

- **Secrets are generated**, never shipped as defaults: the database password
  and `FOLIO_SECRET` (it encrypts saved AI keys;
  never change it afterwards).
- **`PUBLIC_URL`** is the address people open. Invitation and share links are
  built from it, and it decides whether cookies are HTTPS-only. It must match
  the address in the browser.
- PostgreSQL and Redis are reachable only from inside the stack.
- Redis holds transient data only (presence, rate limits) and is not persisted.

## Check an installation

```bash
node deploy/smoke.mjs https://wiki.example.com admin@example.com
```

[`smoke.mjs`](smoke.mjs) needs Node 24+, a **fresh** instance and its
`FOLIO_BOOTSTRAP_ADMIN_EMAIL` as the second argument. It creates
the first account, a space and a page, and opens a real-time (WebSocket)
connection to the page. It also uploads and downloads an attachment and a
binary file page byte for byte. Delete the instance, or that space, afterwards.

## Updating and backups

Every kit's README has its own steps. In short: take a backup, pull the new
image, restart; the database migrates itself on start. Back up Postgres and the data volume (`/app/data`). With S3, also back up
the bucket. Stop writes while you capture them. Text and versions are in
Postgres; the asset store alone cannot rebuild them.
Details: [docs/INSTALL.md](../docs/INSTALL.md#backup-and-restore).

## Asset configuration

Every kit defaults to `ASSET_BACKEND=local` with a volume at `/app/data`.
The app stores bytes in `data/assets`. Postgres holds text and versions; Redis
is transient. The Compose kits expose `ASSET_BACKEND`, `S3_ENDPOINT`,
`S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY` and `S3_SECRET_KEY`. For other kits,
set the same variables in the platform's environment settings. Keep credentials
in its secret manager. Create the private bucket before starting the app.

See the DigitalOcean, Fly and Railway guides for provider mappings and limits.
No kit moves existing blobs when you change the backend. The Helm kit uses
`sotai.assetBackend` and `sotai.extraEnv` for the same settings.

[DEPLOY-REPORT.md](../docs/DEPLOY-REPORT.md) records the local image and smoke
checks. No cloud kit was deployed for this change. Published image tags and
hosted marketplace templates are external to this branch; choose an image
built from the content-store release before using these updated kits.
