# Sotai on Fly.io

Fly.io is possible but not a one-click: there is no template format that
creates an app, a volume and a database together, so this is a short recipe
around [`fly.toml`](fly.toml). It has not been run on a live Fly account; it
follows Fly's documentation. Treat it as a starting point and tell us what differs.

Run one machine: live editing rooms stay in the server process. This recipe
uses a persistent volume for local assets and assistant state, plus a Postgres
database and Redis service. It has not been deployed as part of this change.

## Recipe

Install `flyctl` and sign in, then from this directory:

```bash
# 1. Edit fly.toml: app name and region.
fly launch --copy-config --no-deploy

# 2. The volume for local assets and assistant state, in the same region.
fly volumes create sotai_data --size 10 --region ams

# 3. A PostgreSQL database, attached to the app (this sets DATABASE_URL).
fly mpg create
fly mpg attach <cluster> --app <your-app>

# 4. Secrets: the address people open, and the encryption key.
fly secrets set PUBLIC_URL=https://<your-app>.fly.dev FOLIO_SECRET=$(openssl rand -hex 32)

# 5. Create Redis, then set REDIS_URL to its connection URI.
fly redis create
fly secrets set REDIS_URL=<redis-uri> FOLIO_BOOTSTRAP_ADMIN_EMAIL=admin@example.com

# 6. Deploy and check.
fly deploy
node ../smoke.mjs https://<your-app>.fly.dev admin@example.com   # on a fresh instance only
```

## Tigris object storage

For S3 storage, create a private [Tigris bucket](https://fly.io/docs/tigris/).
Set `ASSET_BACKEND=s3` in `fly.toml`. Map the generated credentials to the names
Sotai reads with `fly secrets set` or the secret manager:

| Sotai variable | Tigris value |
|---|---|
| `S3_ENDPOINT` | `AWS_ENDPOINT_URL_S3` |
| `S3_REGION` | `AWS_REGION` |
| `S3_BUCKET` | `BUCKET_NAME` |
| `S3_ACCESS_KEY` | `AWS_ACCESS_KEY_ID` |
| `S3_SECRET_KEY` | `AWS_SECRET_ACCESS_KEY` |

Sotai does not read `BUCKET_NAME`. Keep the mounted volume for assistant state.
Back up the bucket separately. Changing the backend does not move existing blobs.

## Update and backup

- Update: `fly deploy` again (the image tag in `fly.toml` decides what you get;
  pin a release for control). The database migrates itself on start.
- Backup: `fly volumes snapshots create <volume-id>` for the data volume, plus
  your database provider's backups (or `pg_dump` over `fly proxy`). Keep a copy
  outside Fly as well.
