# Delegated Entra token acceptance

This gate checks `docs/design/entra-delegated-tokens-FAILURE-LIST.md` against
the real Sotai server. It imports no product module. Run it alone.

```sh
node --import tsx e2e/entra-delegated/run.ts
node --import tsx e2e/entra-delegated/run.ts --only=R03,S04
node_modules/.bin/tsrs -p e2e/entra-delegated/tsconfig.json --noEmit
```

You need Node 24 or later, installed dependencies, and Docker Compose.
The gate reuses `e2e/entra/stack.ts`, `world.ts`, `compose.yaml`, and
`fakeEntra.ts`. It uses ports 5330, 5331, 5830, 6730, and 8330.
It refuses an existing `data/` or `.env`. It needs no web build or browser.
It never calls Microsoft. The issuer, metadata, keys, and redirects are local.

The stack supplies `ENTRA_ISSUER`, `ENTRA_TENANT_ID`, and `ENTRA_CLIENT_ID`.
The gate supplies `ENTRA_API_AUDIENCE` and `ENTRA_DELEGATED_CLIENT_IDS`.
Each run has an empty database, Redis, and data directory. Cleanup removes
the owned server processes, containers, volumes, and data directory.
Receipts remain in `artifacts/entra-delegated/<run>/`:

- `results.json`: source commit, exact command, HTTP observations, result, and cleanup state.
- `report.md`: per-row and per-check results.
- `server-delegated.txt`: server logs, including restarts.

Exit 0 means all selected checks pass. Exit 1 means RED or HARNESS_ERROR.
Fixture failures are HARNESS_ERROR. Product assertions are RED.
Rejection checks include an accepted delegated-token control. Blanket 401
responses cannot make a rejection check pass.

## Fixture controls

The gate verifies the fake signature with the published key through `jose`.
It verifies local metadata, key-set failure, and key-set recovery directly.
It creates Alex and Blair through the real Entra sign-in redirects.
It creates private spaces, grants, a restricted page, and text through REST.
It verifies their access and search index through PAT-authenticated MCP.
It verifies a session-authenticated socket upgrade and a real OAuth code flow.
These controls pass before the new behavior runs.

`S04` also checks existing PAT and OAuth reads, creation, updates, and denied
restricted-page reads. No production seam or product export was added.

## Failure-list map

Each named check lives in `cases.ts`. `negative()` creates paired rejection
and valid-token checks. `fixtures()` supplies the controls above.

| Row | Check and observable contract | Baseline |
|---|---|---|
| E01 | Outside signing key, unknown kid, RS384: 401; valid RS256 control admits | RED, 3 |
| E02 | Different v2 issuer and v1 issuer: 401; configured issuer admits | RED, 2 |
| E03 | Wrong audience: 401; both allowed audiences and delegated scopes admit | RED, 2 |
| E04 | Outside tenant: 401; configured tenant admits | RED, 1 |
| E05 | Outside or missing azp: 401; approved app admits | RED, 2 |
| E06 | Missing scp, roles-only, unrelated scopes, substring scopes: 401; valid scope admits | RED, 4 |
| E07 | exp/nbf outside 300-second skew: 401; 240-second skew admits | RED, 1 |
| E08 | Empty client list: 401; restored list admits the same token | RED, 1 |
| E09 | Cold key-set outage: 401; next request after recovery: 200 and observed key fetches | RED, 1 |
| R01 | Unknown or absent oid: 401; bound oid admits | RED, 2 |
| R02 | Admit, disable, reuse token: 401; fresh token while disabled: 401 | RED, 1 |
| R03 | Read denies create/update without changes; Write creates and updates | RED, 1 |
| R04 | sotai_list_spaces/sotai_list_tree/sotai_search_pages/sotai_read_page filter inaccessible content | RED, 1 |
| R05 | Alternate two people through one app; spaces, search, and reads stay separate | RED, 1 |
| R06 | Admin DELETE agent key; existing/fresh tokens fail; other person still reads | RED, 1 |
| R07 | Repeat calls retain binding and nat; CreateAgent count and public audit stay unchanged | RED, 1 |
| S01 | REST, socket, and link revoke match anonymous rejection; link remains usable | RED, 1 |
| S02 | Admin cookie cannot widen token scope or page rights; invalid token cannot fall back | RED, 1 |
| S03 | Sotai prefix plus valid Entra JWT: 401 with no Entra discovery requests | RED, 1 |
| S04 | PAT and Sotai OAuth initialize, read, create, update, and filter pages | PASS, 1 |

## Baseline receipt

Source: `2fa8122cca4a2c75135a4bbf16c4540533c25ae4`, before product changes.
Command: `node --import tsx e2e/entra-delegated/run.ts`.
Receipt: `artifacts/entra-delegated/1793710435637-72643/results.json`.
Exit: 1. Results: 28 RED checks, one PASS behavior check, one PASS fixture group,
zero HARNESS_ERROR results. Cleanup completed.

All RED checks fail because valid delegated tokens receive HTTP 401.
E09 fails on its recovery request receiving 401. Negative requests receive
the required 401 today, but admission controls keep those checks RED.
Rights, identity reuse, disable, and revoke assertions after admission have
not executed against a delegated principal. They need the implementation.
No row is omitted. Runtime green acceptance is not claimed.

The gate-specific `tsrs` check passes. `npm run typecheck` exits 2 in
existing web files. HeroUI Pro lacks submodules including `data-grid`,
`timeline`, and `chat-conversation` after the permitted `npm ci` install.
The resulting implicit-any errors also occur outside this gate.
The parent confirmed this failure predates this work and is outside scope.
No protected file was changed. No full suite or web build ran.

## Gaps and decisions

- R06 has a real admin route: `DELETE /api/agents/:id`. The encoded designed key is the id.
- R07's public audit lists revocations only. It cannot expose creation count or enumerate agent bindings.
- R07 uses read-only database counts and bindings as an approved fallback, alongside real MCP and public audit calls.
- The parent clarified S03: prepend `folio_pat_` or `folio_oat_` to a valid Entra JWT; require 401.
- The design does not state how an existing agent ceiling changes when the same person switches Read and Write tokens.
- The checks avoid choosing that policy. The first successful delegated call for Alex requests Write.
- E09 tests a cold process cache. Behavior during an outage with cached keys is outside the stated failure row.
- No callback-route acceptance, panel runtime, or due-task delivery is in this layer.
