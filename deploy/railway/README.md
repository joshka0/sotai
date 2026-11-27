# Sotai on Railway

[Railway](https://railway.com/) runs containers with managed Postgres and Redis
and gives each service a public HTTPS address. A Railway template deploys the
whole stack from one button.

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/sotai)

The template is published at <https://railway.com/deploy/sotai>. If you prefer
to see each part, follow "Without the template" to build the same project by
hand in about five minutes.

**You need:** a Railway account on the Hobby plan or higher (the free trial's
0.5 GB volume and RAM are too small), and the image
`ghcr.io/joshka0/sotai` published and public.

## Without the template

1. **New Project** > **Empty project**.
2. **+ Create** > **Database** > **Add PostgreSQL**.
3. **+ Create** > **Database** > **Add Redis**.
4. **+ Create** > **Docker Image** > `ghcr.io/joshka0/sotai:latest`. Name the service `sotai`.
5. In the `sotai` service open **Variables** and add the ones from the table below.
6. **Settings** > **Networking** > **Generate Domain**, with port `4870`.
7. Right-click the service (or **Settings** > **Volumes**) > **Attach volume**, mount path `/app/data`.
8. **Settings** > **Deploy** > **Healthcheck Path**: `/api/health`.
9. Deploy. Open the generated domain; the account you create with the address in `SOTAI_BOOTSTRAP_ADMIN_EMAIL` is the administrator.

## Template specification

What the published template contains
([Railway: create a template](https://docs.railway.com/guides/create)).
Three services, one volume.

| Service | Source | Notes |
|---|---|---|
| `Postgres` | Railway PostgreSQL template | Defaults |
| `Redis` | Railway Redis template | Defaults |
| `sotai` | Docker image `ghcr.io/joshka0/sotai:latest` | Volume `/app/data`; public networking on port `4870`; healthcheck path `/api/health` |

Variables of the `sotai` service:

| Variable | Value | Why |
|---|---|---|
| `NODE_ENV` | `production` | |
| `PORT` | `4870` | The port the app listens on, and the one Railway routes to |
| `ASSET_BACKEND` | `local` | Uploads go to the volume |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | Reference variable |
| `REDIS_URL` | `${{Redis.REDIS_URL}}?family=0` | Reference variable; `?family=0` lets the client reach Redis over Railway's private network, which uses IPv6 |
| `PUBLIC_URL` | `https://${{RAILWAY_PUBLIC_DOMAIN}}` | Links in invitations and shares; HTTPS-only cookies |
| `SOTAI_SECRET` | `${{secret(64, "abcdef0123456789")}}` | Generated at deploy time ([template functions](https://docs.railway.com/guides/create#dynamic-variables)); never change it afterwards |
| `CURSOR_AGENT_WORKSPACE_ROOT` | `/app/data/assistant/workspaces` | Assistant workspaces live on the volume |
| `CURSOR_AGENT_STATE_DIR` | `/app/data/assistant/state` | Assistant state lives on the volume |
| `SOTAI_BOOTSTRAP_ADMIN_EMAIL` | empty | The address that may create the first account (the administrator) |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` | empty, optional | "Sign in with Microsoft" |
| `CURSOR_API_KEY` | empty, optional | Shared AI assistant key |

Template description (marketplace): "Open-source collaborative team wiki: real-time
editing, AI agents over MCP". Category: AI/ML.

## Sizing and cost

Railway bills by use. The stack idles at about 0.5 GB of RAM for the app and a
little for each database, plus the volume (billed per GB). Hobby gives a 5 GB
volume per service; Pro allows more. Check Railway's
[pricing](https://docs.railway.com/reference/pricing/plans) for today's numbers.

## Update

Open the `sotai` service > **Settings** > **Source** and redeploy, or change
the image tag (pin `v0.1.0` to update on your terms). The app migrates the
database when it starts. A redeploy of a service with a volume causes a brief
downtime; Railway does that on purpose.

## Backup

Railway has [volume backups](https://docs.railway.com/volumes/reference)
(manual and scheduled) for `/app/data`. For the database use the Postgres
service's backups, or from your machine with the Railway CLI:

```bash
railway run --service Postgres sh -c 'pg_dump "$DATABASE_PUBLIC_URL"' > sotai-db.sql
```

(`DATABASE_PUBLIC_URL` exists when the Postgres TCP proxy is enabled.)

## Limits and things to know

- One replica only: Railway volumes do not work with replicas.
- Volumes can grow but not shrink.
- If Sotai logs `[redis] unavailable` after the first deploy, Railway's private
  network is IPv6, so the template already sets the Redis URL to
  `${{Redis.REDIS_URL}}?family=0`; check that suffix if you built the project
  by hand. Sotai keeps working without Redis, with per-process rate limits, but
  fix it.
- The template was published without a trial deployment from the template
  itself, so it is written from Railway's documentation. Please tell us what
  differs.

## Object storage

The local setup above persists assets in `/app/data/assets`. Railway also offers
[buckets](https://docs.railway.com/storage-buckets). The mapping is:

| Sotai variable | Bucket credential |
|---|---|
| `ASSET_BACKEND` | `s3` |
| `S3_ENDPOINT` | Endpoint |
| `S3_REGION` | Region |
| `S3_BUCKET` | Actual bucket name |
| `S3_ACCESS_KEY` | Access key ID |
| `S3_SECRET_KEY` | Secret access key |

Current Railway buckets require virtual-hosted URLs. Sotai forces path-style
URLs, so the current client cannot use those buckets. Keep `local` or use an
S3 service that accepts path-style requests. No Railway bucket run is claimed.
