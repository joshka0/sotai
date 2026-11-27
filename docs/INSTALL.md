# Installing Sotai

Sotai runs as three containers: the application, PostgreSQL and Redis. One
command starts all of them.

- [On your computer](#on-your-computer)
- [On a server with HTTPS](#on-a-server-with-https)
- [Settings](#settings)
- [Updating](#updating)
- [Backup and restore](#backup-and-restore)
- [One-click and PaaS](#one-click-and-paas)
- [Other platforms](#other-platforms)
- [When something goes wrong](#when-something-goes-wrong)

## On your computer

1. Install [Docker Desktop](https://docs.docker.com/get-docker/) and
   [Git](https://git-scm.com/downloads), and start Docker.
2. Open a terminal and run:

   ```bash
   git clone https://github.com/joshka0/sotai.git
   cd sotai
   docker compose up -d
   ```

3. Wait for the first build to finish. It takes a few minutes and downloads
   about 1 GB.
4. Put `SOTAI_BOOTSTRAP_ADMIN_EMAIL=you@example.com` into `.env` and run
   `docker compose up -d` again. Open <http://localhost:4870>, choose **Create
   the first account** and use that address. It becomes the administrator.
5. Name a space and create a document, whiteboard or table.

To stop Sotai: `docker compose stop`. To start it again: `docker compose up -d`.
Your pages stay where they are.

## On a server with HTTPS

You need a server with Docker, a domain name, and a DNS record for that domain
pointing at the server. Ports 80 and 443 must be open.

```bash
git clone https://github.com/joshka0/sotai.git
cd sotai
cp .env.example .env
```

Edit `.env`:

```bash
PUBLIC_URL=https://wiki.example.com
SOTAI_DOMAIN=wiki.example.com
SOTAI_BIND=127.0.0.1
```

Then start Sotai together with the bundled HTTPS proxy:

```bash
docker compose --profile https up -d
```

The proxy ([Caddy](https://caddyserver.com/)) obtains the certificate and
renews it by itself.

**Your own reverse proxy** works too. Skip `--profile https`, keep
`SOTAI_BIND=127.0.0.1`, and forward requests to `127.0.0.1:4870`. The proxy
must pass WebSocket connections through (`Upgrade` and `Connection` headers) —
real-time editing uses them.

**Without HTTPS** (a home or office network), set `PUBLIC_URL` to the exact
address people type, for example `PUBLIC_URL=http://192.168.1.20:4870`. With
an `http://` address Sotai does not mark its cookies as HTTPS-only, so signing
in works. Do not expose such an instance to the internet.

## Settings

All settings live in the `.env` file next to `docker-compose.yml`. Copy
`.env.example` to `.env` and change what you need. After editing, apply with
`docker compose up -d`. A setting left empty or unset keeps its default.

| Setting | Default | What it does |
|---|---|---|
| `PUBLIC_URL` | `http://localhost:4870` | The address people use to open Sotai. Required in production. Invitation and share links are built from it. The only trusted origin: a cookie-authenticated write from another `Origin` gets 403. |
| `SOTAI_PORT` | `4870` | Port on the host machine. |
| `SOTAI_BIND` | `0.0.0.0` | `127.0.0.1` makes Sotai reachable from the same machine only. |
| `SOTAI_DOMAIN` | — | Domain for the bundled HTTPS proxy. |
| `SOTAI_SECRET` | generated | Required, at least 32 characters. Encrypts saved AI keys, signs session cookies and encrypts sign-in state. See below. |
| `SOTAI_BOOTSTRAP_ADMIN_EMAIL` | — | The one address that may sign up without an invitation. The sign-in screen then offers **Create the first account**, and the account becomes an instance administrator. |
| `SOTAI_SESSION_TTL_SECONDS` | `2592000` (30 days) | Session lifetime. It counts from sign-in and is not extended. |
| `POSTGRES_PASSWORD` | `sotai` | Database password, applied when the database is first created. |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` | — | Turn on "Sign in with Microsoft". Set all three or none. `ENTRA_TENANT_ID` is a comma-separated list of allowed tenant ids. See [Sign in with Microsoft](#sign-in-with-microsoft). |
| `ENTRA_ISSUER` | `https://login.microsoftonline.com/<first tenant>/v2.0` | Issuer of the ID token. |
| `ENTRA_GRAPH_URL`, `ENTRA_SYNC_INTERVAL_MINUTES` | Graph v1.0, `15` | Directory sync. See [Directory sync](#directory-sync). |
| `CURSOR_API_KEY` | — | Server-wide fallback key for the AI assistant, used when neither the person, the space nor the instance has a key of their own. Administrators can also set an instance key and per-space keys in the interface; those win over this variable. |
| `PUBLIC_SITES_DOMAIN` | — | Parent domain for the subdomains of public sites, for example `sites.example.com`. See [Public sites](#public-sites). |
| `PUBLIC_EXPORT_PER_MINUTE` | `6` | PDF and DOCX downloads one address may start per minute on public sites. |
| `AGENT_SERVICE_URL` | — | Base URL of the external agent service. Empty: an administrator cannot select the assistant runtime `agent`. |
| `AGENT_SERVICE_AUDIENCE` | `AGENT_SERVICE_URL` | The service's audience in the run grant and in the event token of task due reminders. |
| `TASK_REMINDER_TIME_ZONE` | `Europe/Helsinki` | IANA zone of task due reminders: a task is reminded once, from 09:00 on its due date in this zone. Reminders run only when `AGENT_SERVICE_URL` is set. An unknown zone stops the start. |
| `TASK_DONE_STATES` | `Done,Closed,Cancelled` | Comma-separated `state` values that finish a task, compared case-insensitively. A task in one of them gets no reminder. An empty value stops the start. |
| `PUBLIC_ASSISTANT_RUNS_PER_HOUR` | `50` | Questions one address may ask Sotai AI per hour across all public sites. |
| `PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR` | `200` | Questions all visitors of one public site together may ask Sotai AI per hour. |
| `TRUST_PROXY` | off | Set `true` behind a reverse proxy on the same host or Docker network so the sign-in rate limit is per visitor instead of one shared bucket. Only a proxy on a loopback or private address is believed. |
| `SOTAI_DEMO_MODE` | off | `1` turns on public-demo mode for running your own demo: one-click demo accounts and a banner, and tokens, the assistant, import, new spaces, share links and invitations are disabled. The accounts it offers are listed in `SOTAI_DEMO_ACCOUNTS` (a JSON array, in single quotes in `.env`); `SOTAI_DEMO_RESET_HOURS`, `SOTAI_DEMO_MAX_UPLOAD_MB`, `SOTAI_DEMO_MCP_RPM` and `SOTAI_DEMO_MCP_WRITES_PER_HOUR` are optional. See `.env.example`. |
| `ASSISTANT_ASK_TIMEOUT_MS`, `ASSISTANT_AGENT_TIMEOUT_MS`, `ASSISTANT_IDLE_TIMEOUT_MS` | `300000`, `1800000`, `600000` | Deadlines of one assistant run of any runtime in milliseconds: Ask mode, Agent mode, and no model or tool activity. Empty keeps the default. |

### Asset storage

`ASSET_BACKEND=local` is the default. The app stores binaries under
`/app/data/assets`; the Compose volume persists them. There is no asset-path
variable. Postgres stores metadata and references for both backends.

To use S3, create a private bucket and set these values in `.env`:

| Variable | Value |
|---|---|
| `ASSET_BACKEND` | `s3` |
| `S3_ENDPOINT` | The provider's S3 endpoint |
| `S3_REGION` | Provider region; defaults to `us-east-1` |
| `S3_BUCKET` | Existing bucket name |
| `S3_ACCESS_KEY` | Scoped key with object read and write access |
| `S3_SECRET_KEY` | Matching secret key |

The client uses path-style requests. It creates objects, not buckets. Supply
both key variables, or use the AWS SDK credential chain. Keep keys private.
Sotai proxies asset bytes; no public bucket or CORS setup is needed.
Changing backends does not migrate existing blobs. The app never deletes blobs.

For development, `docker compose -f docker-compose.dev.yml up -d` starts
Postgres and Redis. The source process stores local assets in `data/assets`.
Add `--profile s3` to start MinIO. Open its console at `http://localhost:9101`
and create a private `sotai-assets` bucket. Copy `.env.dev.example` to `.env`
and enable its S3 variables for that mode. The development MinIO credentials
are in `docker-compose.dev.yml`; do not use them outside your machine.

### Link previews

When someone pastes a link to your Sotai into LinkedIn, Telegram or a
similar app, the app reads the first page the server returns and shows a card.
Sotai writes the card's tags (`og:*` and `twitter:*`) into that page: a neutral
title and description and a Sotai picture by default, or the public-demo text
and picture when `SOTAI_DEMO_MODE=1`. A share link shows the shared page's own
title and excerpt instead.

| Setting | What it does |
|---|---|
| `SOTAI_OG_TITLE` | Title of the card. |
| `SOTAI_OG_DESCRIPTION` | Description under the title. |
| `SOTAI_OG_IMAGE` | Picture, ideally 1200x630: a path under your site (for example `/og/og-sotai.png`) or an absolute address. |

Any of them left empty keeps the default. The bundled pictures
(`web/public/og/`) carry the project's own name and address; point
`SOTAI_OG_IMAGE` at your own picture if the card should look like your
installation. Set `PUBLIC_URL` to the public address: the card's links are
built from it, and behind a proxy the address the server sees may be internal.

These cards are the same for everyone.

### Optional analytics hook (off by default)

Sotai sends no telemetry. Nothing in it contacts the Sotai authors or anyone
else about how you use it, and a default install never will.

For people who run a public demo or a showcase instance and want to see how it
is used, there is an opt-in hook for a [PostHog](https://posthog.com) project
that you own. It stays off until you set a project key:

| Setting | What it does |
|---|---|
| `SOTAI_POSTHOG_KEY` | Your PostHog project token (the public `phc_...` key). Empty means off: the browser never loads the analytics library and the server never opens a connection. |
| `SOTAI_POSTHOG_HOST` | Ingestion host, for example `https://eu.i.posthog.com`. Default `https://us.i.posthog.com`. |

When it is on, the web app sends anonymous events only: which kind of page was
opened or edited (document, table, board, form, file), the space slug, whether
a search found anything, and the steps of an AI-app connection. It never sends
page text, titles, search words, names or e-mail addresses. Visitors are not
identified and get no person profile; the visit id is kept in the tab's session
storage, not in a cookie. Session recordings, if you enable them in PostHog,
mask all inputs and the content of pages, tables, boards, forms and files. The
browser's Do Not Track setting turns it off. In PostHog, also enable "Discard
client IP data" for the project.

### Optional error reporting (off by default)

Sotai can report its own errors to a [Sentry](https://sentry.io) project that
you own, and show a "Report a problem" item in the user menu that sends a
message (an optional screenshot and, if the person leaves the box ticked, a
masked recording of their recent actions) to the same project. The same dialog
opens from the "Found an issue?" link in a board's help dialog and from a
"Report a problem" button on the error screens, with the crash attached. Nothing is reported to
the Sotai authors. It stays off until you set a DSN:

| Setting | What it does |
|---|---|
| `SENTRY_DSN` | The DSN of your Sentry project (a public key). Empty means off: the browser never loads the Sentry library, the server never opens a connection and the menu item is not shown. |
| `SENTRY_ENVIRONMENT` | The environment tag. Default `production` when `NODE_ENV=production`, otherwise `development`. |
| `SENTRY_TRACES_SAMPLE_RATE` | Share of requests traced, 0 to 1. Default `0.1`; `0` turns tracing off. It also sets the share of server traces (see request tracing below). |
| `SENTRY_RELEASE` | The release name shown in Sentry. Default: the build's `SOTAI_RELEASE` (the image tag or short git sha when you build it with `--build-arg SOTAI_RELEASE=...`), or none. |
| `SENTRY_REPLAY` | Session Replay in the browser, with all text hidden (see below). On when `SENTRY_DSN` is set; `0`, `false` or `off` turns it off. |
| `SENTRY_REPLAY_ON_ERROR` | 0 to 1: the share of visits with an error whose last minute of actions is sent with the error. Default `1`. |
| `SENTRY_REPLAY_SESSION_RATE` | 0 to 1: the share of whole visits recorded and sent from the start. Default `0`: nothing is sent unless there is an error or the person attaches it to a report. |
| `SENTRY_PROFILES` | `1` profiles the server process continuously. Default off. Uses the optional `@sentry/profiling-node` package; if it cannot load on your platform, profiling is skipped. |

What is sent: unhandled errors in the server and in the browser, server
requests that end in a 5xx, a sample of performance traces, and the internal id
of the signed-in user (no name, no e-mail). When a person uses "Report a
problem": the message they typed, a screenshot only if they attach or paste
one, the page address without its query string, the page id and kind, the
release and the browser.

Recording of recent actions (Session Replay). Unless `SENTRY_REPLAY=0`, the
browser keeps the last minute or so of what a person did in a tab (clicks,
scrolling, which screens opened) in memory only. It leaves the browser in three
cases: an error happens (`SENTRY_REPLAY_ON_ERROR`), the visit is among the
sampled ones (`SENTRY_REPLAY_SESSION_RATE`), or the person leaves "Attach a
recording of recent actions (text hidden)" ticked when sending a report (it is
ticked by default and the person can untick it; unticked, nothing is sent and
the buffer is not attached). Everything is masked by default: all text, form
fields and images are replaced by placeholders, board drawings (canvas) and
embedded frames are not recorded, and no request or response bodies or headers
are captured. Only fixed interface chrome that is explicitly marked (the board
View/Edit switch, the error screens, the report dialog) shows its words. Click
trails keep the element's CSS path (tag, id, classes), never its text or
labels.

What is never sent: page content or titles, search words, text typed in forms
and editors, request bodies, cookies, `Authorization` headers, query strings
(share links and tokens ride in them; a share token in a path is replaced by
`[token]`). Page text, titles and typed text are masked in any recording, not
removed from the page itself, so treat a recording as personal data of your
users and keep the Sentry project private. Expected 4xx answers (not found,
forbidden, validation, rate limits) are not reported. Sentry itself derives a
country from the visitor's IP address when an event arrives; turn on "Prevent
Storing of IP Addresses" in the project's Security & Privacy settings if you do
not want that.

Readable stack traces for the web app need source maps. A build that is given
`SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_URL` (for a
non-US region, for example `https://de.sentry.io`) and `SOTAI_RELEASE`
uploads them to Sentry and deletes the `.map` files from the output, so they
are never served. Without the token the build makes no source maps at all. In a
Docker build pass the token as a secret, not an argument:

```bash
docker build \
  --build-arg SOTAI_RELEASE=$(git rev-parse --short HEAD) \
  --build-arg SENTRY_ORG=my-org --build-arg SENTRY_PROJECT=my-project \
  --build-arg SENTRY_URL=https://de.sentry.io \
  --secret id=sentry_auth_token,src=./sentry-token.txt \
  -t sotai .
```

### Optional request tracing (off by default)

The server can send a trace of each sampled request to an OpenTelemetry
receiver over OTLP/HTTP. A trace holds the route, the status, the timings and
the database statements with placeholders. It never holds query strings,
tokens in paths, headers, cookies, bodies, statement parameters or the
caller's address. When `SENTRY_DSN` is also set, the same traces go to Sentry,
and each error report joins the trace of its request.

| Setting | What it does |
|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Base URL of the receiver, for example `http://otel.example.com:4318`. Empty means off: no module is instrumented and no connection opens. |
| `SENTRY_TRACES_SAMPLE_RATE` | Share of requests traced, 0 to 1. Default `0.1`. |
| `OTEL_SERVICE_NAME` | `service.name` of the traces. Default `sotai`. |
| `SOTAI_SERVICE_NAMESPACE` | `service.namespace`, to tell instances apart in a shared receiver. Default `sotai`. |

`service.version` is the build's `SOTAI_RELEASE`. Health checks and static
files are not traced.

### The secret

`SOTAI_SECRET` must be at least 32 characters long. Sotai uses it to encrypt
saved AI keys, to sign session cookies and to encrypt sign-in
state. If you leave it empty with the
bundled compose file, a random one (64 hex characters) is generated on first
start and stored on the data volume as `/app/data/.sotai-secret`. It is
included in the data backup described below.

If you set your own (`openssl rand -hex 32`), never change it afterwards.
Credentials saved earlier would stop decrypting and would have to be entered
again. It also signs everybody out.

### Accounts and invitations

Accounts come from invitations only. The one exception is the address in
`SOTAI_BOOTSTRAP_ADMIN_EMAIL`: it may sign up once without an invitation and
becomes an instance administrator.

Only an instance administrator creates invitations. Each invitation names one
email address, works once and expires after 7 days by default (90 days at
most). An administrator can revoke it.

### Sign in with Microsoft

1. In Microsoft Entra ID, register an application (**App registrations → New
   registration**). Register the redirect URI
   `<PUBLIC_URL>/api/auth/callback/entra`.
2. Create a client secret.
3. Set `ENTRA_TENANT_ID` (one or more tenant ids, comma-separated),
   `ENTRA_CLIENT_ID` and `ENTRA_CLIENT_SECRET`. Sotai accepts a sign-in only
   when the `tid` claim of the ID token is in the list.

A new Microsoft user is created at the first sign-in and is not an
administrator. Sotai does not link a Microsoft sign-in to an existing password
account with the same email: it refuses that sign-in.

#### Directory sync

Sotai can read the people and groups of the app from Microsoft Graph (see
[ADR 0028](adr/0028-entra-sync-pulls-from-graph.md)). It uses the same
`ENTRA_CLIENT_ID` and `ENTRA_CLIENT_SECRET`, and needs no new secret.

1. On the app registration, add the **application** permissions
   `User.Read.All`, `GroupMember.Read.All` and `Application.Read.All`, and ask
   an administrator of the tenant to grant consent.
2. On the **enterprise application** of the same app, turn on **Assignment
   required**, and assign the users and groups that may use Sotai. Only the
   assigned users, and the members of assigned groups, are synced. Each
   assigned group becomes a synced group in Sotai.
3. Open **Access → People** as an instance administrator. The **Entra sync**
   block shows the last run, and **Sync now** runs it at once.

A run adds new people, enables returning ones, updates names and work emails,
and disables people who are no longer assigned or whose Entra account is
disabled. It removes a person whom Entra has deleted. A local account with the
same work email is converted to a Microsoft account. If a run would disable or
remove more than 10 people (or more than 10 % of the synced people), or nobody
is assigned, it changes nothing and waits: choose **Apply held changes** to
confirm. The button confirms the plan shown on the screen; if Entra has changed
since, the run holds again with the new plan.

A run turns off only what it turned off. A person whom an administrator
disabled in Sotai stays disabled until an administrator enables them. If
Entra removes that person from the app, the run also records its own reason,
so an administrator's enable does not turn the person on while Entra still
excludes them. A group that Entra unassigns is deleted in Sotai; if Entra
assigns it again, Sotai creates a new group for it, and the old group's space
roles do not return.

| Variable | Default | Meaning |
|---|---|---|
| `ENTRA_GRAPH_URL` | `https://graph.microsoft.com/v1.0` | Microsoft Graph base URL. |
| `ENTRA_SYNC_INTERVAL_MINUTES` | `15` | Minutes between runs. `0` turns the schedule off; **Sync now** still works. |

The token comes from the origin of `ENTRA_ISSUER`.

A reverse proxy must pass `/api/*` and `/.well-known/*` to Sotai.

### Public sites

A space can be published as a read-only website that anyone can open without an
account: a space or instance administrator opens the space menu, chooses
"Publish as website" and sets who can read the space to **public**. The first
of the three addresses below needs nothing from the operator; the other two do.

| Address | What the operator does |
|---|---|
| `https://wiki.example.com/public/<space>` | Nothing. It works as soon as the space is public. Set `PUBLIC_URL` to the public address of your Sotai. |
| `https://<label>.sites.example.com` | Set `PUBLIC_SITES_DOMAIN=sites.example.com`, then the steps below. A space administrator then picks the label. |
| `https://docs.example.com` (a custom domain) | The domain's owner adds `CNAME docs.example.com` pointing to the host of `PUBLIC_URL`; the reverse proxy routes that host to Sotai and holds a certificate for it. The space administrator types the domain into the publishing settings. |

**Subdomains.** Use a domain of its own for sites, such as
`sites.example.com`, not `*.example.com`: a wildcard would catch every other
service you run. A site's host is exactly one label under it.

1. DNS: a wildcard record `*.sites.example.com` pointing at the server (or at
   the reverse proxy).
2. A wildcard certificate for `*.sites.example.com` on the reverse proxy. Wildcard
   certificates need a DNS challenge, so the proxy needs access to your DNS
   provider.
3. The reverse proxy sends those hosts to Sotai (port 4870 in the image),
   keeps the original `Host` header and passes WebSocket connections on
   `/collab` through, or data tables on the site will not update live.

**Custom domains** need the same proxy settings for each domain, with an
ordinary certificate. Sotai recognizes a site by the `Host` header (behind a
trusted proxy, `X-Forwarded-Host`), so the proxy must not rewrite it. A domain
is typed without a scheme or path, cannot be the host of `PUBLIC_URL` and
cannot lie under `PUBLIC_SITES_DOMAIN` (use the subdomain field for that). A
subdomain or domain belongs to one space.

With the bundled HTTPS proxy, a custom domain is one more block in `Caddyfile`
followed by `docker compose --profile https restart caddy`:

```
docs.example.com {
	encode zstd gzip
	reverse_proxy app:4870
}
```

The bundled Caddy cannot issue a wildcard certificate (that needs a Caddy build
with the module for your DNS provider), so for subdomains most people put their
own reverse proxy in front. With nginx, for example, `server_name
*.sites.example.com;`, the wildcard certificate (certbot with a DNS plugin),
`proxy_pass http://127.0.0.1:4870;`, `proxy_set_header Host $host;` and the same
`Upgrade` and `X-Forwarded-*` headers as on the main host.

**Behind a proxy, set `TRUST_PROXY=true`.** The limits on downloads and on
questions to Sotai AI are counted per address; without it every visitor shares
the proxy's address and therefore one budget.

**What to know before publishing.**

- Everything in the space is public except pages with their own access
  restrictions, the `.agent` folder and templates. A restriction is **not
  inherited** by child pages, so look at the whole tree and lock each page that
  must stay closed.
- Search engines may index a public site unless an administrator switches
  "Allow search engines to index this site" off in the publishing dialog. The
  public demo is never indexed.
- A reader on a subdomain or custom domain is always anonymous, even if signed
  in on the main address (the session cookie belongs to one host). "Sign in" on
  the site leads to the main address.
- The limits and the cache of site hosts live in the memory of the server
  process. After you change a site's address or turn publishing off, allow up
  to ten seconds.
- **Ask Sotai AI** on a public site is opt-in per space and runs on the key of
  the space, else of the instance, else `CURSOR_API_KEY`; the owner of that key
  pays for visitors' questions. Without any of them the site says that Sotai AI
  is not set up.

**Public-site metadata.** Sotai serves `robots.txt` and `sitemap.xml` per host.
Site and PDF settings live in Postgres; the asset store holds images and fonts.
Space administrators edit them on **Site & PDF settings**. Let public-site
requests reach Sotai with the original `Host` header. Canonical links and
sitemaps use the primary address chosen in the publishing dialog.

## Updating

```bash
cd sotai
git pull
docker compose up -d --build
```

Database changes are applied automatically when the application starts. Make
a backup first.

## Backup and restore

Stop application writes before you capture a backup. Keep these together:

- Postgres: page bodies, versions, snapshots, access rules and operational data.
- `/app/data`: local assets, the generated secret and assistant state.
- If you use S3, the bucket as well. A data-volume archive does not contain S3 blobs.
- The environment configuration, including `SOTAI_SECRET`, stored privately.

For a local backend:

```bash
docker compose stop app
docker compose exec -T postgres pg_dump -U sotai sotai > sotai-db.sql
docker compose run --rm -T --no-deps --entrypoint tar app czf - -C /app/data . > sotai-data.tgz
docker compose start app
```

For S3, capture the bucket while writes are stopped and before restarting the
app. The app does not copy assets between backends. Restore with the same
backend and all referenced blobs.

Restore onto a fresh installation (no accounts created yet):

```bash
docker compose up -d --wait postgres
docker compose exec -T postgres psql -U sotai -d sotai -q < sotai-db.sql
docker compose run --rm -T --no-deps --entrypoint sh app -c 'tar xzf - -C /app/data' < sotai-data.tgz
docker compose up -d
```

Restore the matching bucket before you start an S3-backed installation.

## One-click and PaaS

Ready-made kits install Sotai from the published image
(`ghcr.io/joshka0/sotai`, for amd64 and arm64) without building
anything. Each kit has its own README with steps, settings, updating and backup.

| Platform | How | Kit |
|---|---|---|
| Any Linux server | one command: `install.sh` | [deploy/vps](../deploy/vps/) |
| Coolify | paste a Compose file (tested: Sotai's own production runs on Coolify) | [deploy/coolify](../deploy/coolify/) |
| Railway | [one-click template](https://railway.com/deploy/sotai) | [deploy/railway](../deploy/railway/) |
| Render | Blueprint, paid plan (disk) | [deploy/render](../deploy/render/) |
| DigitalOcean | Droplet with cloud-init | [deploy/digitalocean](../deploy/digitalocean/) |
| Dokploy | compose + template files | [deploy/dokploy](../deploy/dokploy/) |
| CapRover | One-Click App | [deploy/caprover](../deploy/caprover/) |
| Easypanel | template files | [deploy/easypanel](../deploy/easypanel/) |
| Portainer | stack | [deploy/portainer](../deploy/portainer/) |
| Fly.io | manual recipe | [deploy/fly](../deploy/fly/) |

Everywhere the sizing is the same: **2 GB of RAM, 1 vCPU and 10 GB of disk** at
least. [`deploy/README.md`](../deploy/README.md) has the overview, and
[`deploy/smoke.mjs`](../deploy/smoke.mjs) checks a fresh installation (sign-up,
a space, a page, real-time editing).

## Other platforms

Sotai can run anywhere that runs a container from the `Dockerfile` and
provides all of the following:

- **a long-running process** — not functions that start per request;
- **a persistent disk** mounted at `/app/data`;
- **PostgreSQL** (`DATABASE_URL`) and **Redis** (`REDIS_URL`);
- **WebSocket** connections to the application;
- environment variables `PUBLIC_URL`, `SOTAI_SECRET`, `NODE_ENV=production`,
  `PORT=4870`.

Sotai needs a process that stays alive for WebSocket connections. Per-request
functions cannot host it. The kits use a persistent `/app/data` volume for
local assets and assistant state; Postgres is the durable text store.

## When something goes wrong

**The page does not open.** Check that the containers are running and look at
the log:

```bash
docker compose ps
docker compose logs app --tail 100
```

**Port 4870 is already in use.** Put `SOTAI_PORT=4880` into `.env`, set
`PUBLIC_URL` to match, and run `docker compose up -d`.

**Signing in does nothing on a server.** The address in the browser and
`PUBLIC_URL` must match, including `http` or `https`.

**A public site's address opens the main Sotai, a 404 or a certificate error.**
Check that the host reaches Sotai with its original `Host` header, that a
subdomain is exactly one label under `PUBLIC_SITES_DOMAIN`, that a custom
domain's DNS and certificate exist, and that a host is not the host of
`PUBLIC_URL`. A change to a site's settings takes up to ten seconds to apply.

**A table on a public site does not update live.** The reverse proxy does not
pass WebSocket connections on `/collab` for that host.

**Start from scratch.** This deletes every page and account:

```bash
docker compose down --volumes
```

### PDF text extraction

The image includes Poppler and Tesseract with English data. One background
worker extracts PDF text for search and MCP. Original file bytes do not change.
For source development, provide `pdfinfo`, `pdftoppm` and `tesseract` with
English data on `PATH`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `OCR_MAX_PAGES` | `50` | Maximum PDF pages per job; a positive integer. |

A job has an 80-second deadline from its first claim and at most three
attempts. Each parser command has a 20-second wall limit. The page cap is a
maximum, not guaranteed capacity: a complex PDF below the cap can exceed
the deadline. Encrypted, corrupt and over-limit PDFs remain downloadable.
MCP reports `failed` and a fixed reason. A restart recovers unfinished jobs
within their existing budget. Run one app process per database (ADR 0008).

The Linux image also enforces child address-space, CPU-time and file-size
limits. Source development on macOS enforces CPU time and file size only.
See [OCR processing bounds](adr/0011-ocr-processing-bounds.md).
