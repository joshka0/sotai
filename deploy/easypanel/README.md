# Sotai on Easypanel

[Easypanel](https://easypanel.io/) is a server control panel with app templates.
A template is two files, [`meta.yaml`](meta.yaml) (the form and the texts) and
[`index.ts`](index.ts) (which services to create), plus a logo and a screenshot.

**You need:** an Easypanel server with 2 GB of RAM or more.

## Install now (by hand, 3 minutes)

In a project:

1. **+ Service** > **Postgres**. Name it `sotai-db`. Note the generated password.
2. **+ Service** > **Redis**. Name it `sotai-redis`. Note its password.
3. **+ Service** > **App**. Name it `sotai`.
   - **Source** > Docker image: `ghcr.io/joshka0/sotai:latest`.
   - **Environment**, replacing the words in angle brackets (the project name
     is shown at the top of Easypanel; the database name is the project name):

     ```bash
     NODE_ENV=production
     PORT=4870
     PUBLIC_URL=https://wiki.example.com
     # kingfisher:ignore
     DATABASE_URL=postgresql://postgres:<db password>@<project>_sotai-db:5432/<project>
     REDIS_URL=redis://:<redis password>@<project>_sotai-redis:6379
     ASSET_BACKEND=local
     SOTAI_SECRET=<run: openssl rand -hex 32>
     ```
   - **Domains**: your domain, port `4870`.
   - **Mounts**: a **Volume** named `data` at `/app/data`.
4. **Deploy**. Open the address; the account you create with the address in `SOTAI_BOOTSTRAP_ADMIN_EMAIL` is the administrator.

`SOTAI_SECRET` encrypts saved AI keys. Never change it later.
Set `SOTAI_BOOTSTRAP_ADMIN_EMAIL`. Optional: `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`
("Sign in with Microsoft"), `CURSOR_API_KEY` (shared AI assistant key).

## The template

`index.ts` does the same steps and generates both passwords and the secret.
Easypanel can test a template before it is published: clone
[easypanel-io/templates](https://github.com/easypanel-io/templates), copy this
folder to `templates/sotai/` (the logo as `logo.svg`, plus a `screenshot.png`
such as [`docs/images/document.png`](../../docs/images/document.png)), run
`npm run dev` for the playground, and paste the JSON it produces into
Easypanel's "create a template from JSON" to try the output on a real server. Then run `npm run build` and
`npm run prettier`, and open a pull request. Their checklist asks for a pinned
image version: put the release tag in the default of `appServiceImage` (and
the version in the changelog) once it exists.

## Update

Change the image tag on the `sotai` service (or keep `latest`) and **Deploy**.
The database migrates itself on start. Back up first.

## Backup

Easypanel can back up its Postgres service to S3 from the service page. The
volume `data` is the other half: copy `/app/data` from the app's volume
(Easypanel's server path is `/etc/easypanel/projects/<project>/sotai/volumes/data`)
or from a shell in the app: `tar czf - -C /app/data .`.

## Limits

- One instance of the app.
- Written after the structure of Easypanel's own templates; not run in a live
  Easypanel yet. Their Redis service is password-protected, which the template
  accounts for.

## Asset storage

This kit uses `ASSET_BACKEND=local` and persists `/app/data/assets` on its
`/app/data` volume. Text and versions live in Postgres. For S3, set the six
variables in [the storage reference](../README.md#asset-configuration).
Keep the volume for the secret and assistant state. Back up Postgres, the
volume and, for S3, the bucket together. Switching does not migrate blobs.
