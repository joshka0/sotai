# Sign-in acceptance gate

This suite owns the 33 items in [FAILURE-LIST.md](FAILURE-LIST.md).
It sends HTTP requests and opens real WebSockets against the repository server.
It does not import server modules or read authentication tables.

Run from this worktree:

```sh
e2e/auth/run.sh
```

You need Node 24 or later, npm, and a running Docker daemon with Compose.
If dependencies are absent, the command installs the locked dependencies.
The runner returns nonzero when any case fails. It does not skip missing features.
The regular repository test configuration excludes this separate gate.
The gate's [hand-off](HANDOFF.md) and [change note](CHANGELOG.md) stay in this directory.

## Isolation and evidence

- The server listens on port 4880. The local reset controller uses 4881.
- PostgreSQL 17 uses 5480; Redis 7 uses 6380; the OIDC mock uses 8088.
- Port 4882 is an OAuth callback address. No listener starts there.
- The runner refuses occupied ports, an existing `data/`, or an existing `.env`.
- Every run creates a unique Compose project. PostgreSQL data uses container memory.
- Before each case, the runner stops its server, resets its database and Redis, then starts the server.
- A few cases restart the server without resetting storage to change operator settings.
- The runner stops its recorded server PID and removes its own containers and data on exit.
- The runner keeps the images and npm cache for later runs.

The command writes [report.md](report.md), `artifacts/results.json`,
`artifacts/run.json`, and `artifacts/server.txt`. The report includes counts
and failures for each item. The run file records the source revision,
gate file hashes, reset options, and server PIDs. The server log removes
URL queries, invitation secrets, and credential fields before writing them.

## Server environment

The runner sets these values itself. It never accepts a caller's database URL.
All credentials below are disposable fixture values defined in the runner.
The runner generates the database password and passes it to Compose through
`AUTH_GATE_DATABASE_PASSWORD`. It does not print or persist that password.

| Variable | Local setting |
|---|---|
| `DATABASE_URL` | The runner's PostgreSQL container, database `auth_gate`, port 5480 |
| `REDIS_URL` | The runner's Redis container, port 6380 |
| `PORT` | `4880` |
| `PUBLIC_URL` | `http://127.0.0.1:4880`; the secure-cookie case uses `https` |
| `FOLIO_SECRET` | A local fixture key with at least 32 characters |
| `FOLIO_BOOTSTRAP_ADMIN_EMAIL` | `bootstrap@example.com`; disabled for item 3 |
| `ENTRA_TENANT_ID` | `gate-tenant` |
| `ENTRA_CLIENT_ID` | `gate-client` |
| `ENTRA_CLIENT_SECRET` | A local fixture key |
| `ENTRA_ISSUER` | `http://127.0.0.1:8088` |
| `FOLIO_SESSION_TTL_SECONDS` | `3600`; expiry cases use `2` |

The environment permits no external integration or telemetry settings.
The secure-cookie case checks the header over local HTTP and replays the
captured cookie. It does not prove a browser's HTTPS cookie handling.

## API alignment

[api.ts](api.ts) is the single adapter for unresolved route and field choices.
[client.ts](client.ts) drives the protocols and returns normalized fixture results.
The adapter documents the existing Sotai user, invitation, PAT, space,
page, and connection response shapes. It also names these new assumptions:

- Better Auth email routes use `/api/auth/sign-up/email` and `/api/auth/sign-in/email`.
- Sign-out uses `/api/auth/sign-out`; session inspection uses `/api/auth/get-session`.
- SSO starts at `/api/auth/sign-in/sso` with provider ID `entra` and callback URLs.
- Session inspection exposes `groups` and `grants` for the provisioned SSO account.
- Invitation creation accepts absolute `expiresAt` and returns that same timestamp.
- Invitation inspection returns `valid`; a used invitation must return `false`.
- `FOLIO_SESSION_TTL_SECONDS` sets the issued session lifetime.
- OAuth endpoint addresses come from authorization-server discovery.
- The authorization-server issuer equals `PUBLIC_URL`; `authorizationIssuer` permits adapter alignment.
- Dynamic registration returns `client_id` and accepts standard OAuth client metadata.
- Consent exposes `consent_code` and accepts `{consent_code, accept, scope}`.
- Consent approval returns a redirect in `Location`, `redirect_uri`, or `url`.
- Token exchange and refresh return standard `access_token` and `refresh_token` fields.
- MCP accepts a standard JSON-RPC `initialize` request.

These choices need implementation alignment. They do not authorize a weaker
assertion or a fallback to old authentication endpoints.
The route choices follow the official [SSO documentation](https://better-auth.com/docs/plugins/sso)
and [OAuth provider documentation](https://better-auth.com/docs/plugins/oauth-provider).

## OIDC fixture

`mock-oidc.mjs` runs in the Node container. It uses Node crypto to publish
an RSA public key and sign ID tokens. It serves discovery, authorization,
code exchange, JWKS, and userinfo. No external issuer is contacted.

`POST /control` selects an `example.com` email, tenant `gate-tenant` or
`other-tenant`, and mode `valid`, `signature`, `issuer`, `audience`, `nonce`,
or `expiry`. Each mode changes only its named ID-token property.
Wrong-signature tokens retain the advertised key ID but use another private key.
Expired tokens expired one hour earlier, beyond common clock tolerances.

`GET /stats` confirms the selected mode and actual authorization-code exchange.
Each invalid-token case first completes a valid SSO control through the same issuer.

## Timing assumptions

- Thirty failed login attempts must trigger a temporary limit.
- A session configured for two seconds must fail after three seconds.
- Sign-out and disable must close each open socket within 3.5 seconds.
- Server startup has a 60-second deadline, including module loading and migrations.
- These values live in `api.ts`, except the runner's startup deadline.

## Coverage and permissive-server checks

Each row names an assertion that rejects an allow-all server.
The case counts come from Vitest's registered cases, not assertion counts.

| Item | Cases | Allow-all failure |
|---|---:|---|
| 1 | 1 | Uninvited sign-up must be refused; no account may appear |
| 2 | 1 | Duplicate bootstrap and other uninvited addresses must fail |
| 3 | 1 | Empty-instance sign-up without bootstrap must fail |
| 4 | 4 | Wrong email, expiry, revocation, and reuse must fail |
| 5 | 1 | Anonymous and space-admin invitation creation must fail |
| 6 | 1 | Both credential errors must return 401 with the same body |
| 7 | 1 | Correct password during the active limit must return 429 |
| 8 | 2 | Missing cookie must return 401; cookie flags must match |
| 9 | 1 | A captured cookie after sign-out must return 401 |
| 10 | 2 | Missing, fabricated, and expired sessions must return 401 |
| 11 | 1 | Foreign Origin must fail without changing the account |
| 12 | 2 | Disabled user's session, password, PAT, and OAuth tokens must fail |
| 13 | 2 | Disabling or demoting the last admin must fail |
| 14 | 1 | The SSO user must fail to call the admin API |
| 15 | 1 | Another tenant must fail without creating an account |
| 16 | 5 | Each malformed ID token must fail without creating an account |
| 17 | 1 | An email collision must fail and preserve the password account |
| 18 | 1 | A disabled SSO account must fail to sign in |
| 19 | 1 | A revoked PAT must return 401 |
| 20 | 1 | A fabricated PAT must return 401 |
| 21 | 3 | Each invalid PAT class must return 401 |
| 22 | 5 | PAT use on cookie-only operations must fail without mutations |
| 23 | 1 | Member cookie plus admin PAT must fail to gain admin rights |
| 24 | 1 | MCP without credentials must return 401 |
| 25 | 4 | Missing/plain PKCE, wrong verifier, and code reuse must fail |
| 26 | 3 | Anonymous, PAT, and OAuth consent approval must fail |
| 27 | 1 | An OAuth access token on REST must return 401 |
| 28 | 1 | Refresh replay and all resulting grant tokens must fail |
| 29 | 1 | Revoked connection access and refresh tokens must fail |
| 30 | 1 | MCP with only a valid cookie must return 401 |
| 31 | 6 | Both sockets must reject missing, fake, and expired sessions |
| 32 | 4 | Both socket types must close after sign-out and disable |
| 33 | 5 | Every removed route must return 404 |

The report names weak coverage and fixture failures. Public account-state
checks cannot prove private provider-link storage. The suite samples protected
and admin route families; it does not enumerate every route. Dynamic client
registration covers the contract's registration alternative; CIMD is not tested.
