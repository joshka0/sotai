# ADR 0042 preflight: integration health failure list

Status: failure contract, 2026-11-10. Implemented on both builds, 2026-11-12:
the server and shared code is identical on `main` and `release/react`; the
interface is Foldkit on `main` and React on `release/react`. The independent
tests for H01 to H28 are not written yet.

Contract: the preflight section of ADR 0042 (draft, "Roll out without
downtime") and [ADR 0036](0036-share-node-by-person.md), section
"Microsoft/Entra verification".

On 2026-11-10 a production app registration lacked the Graph application
permission `Domain.Read.All`. The email-proof refresh only logged a warning.
`share_node` answered `no such user` for every email, and nobody saw the
cause. This list names the ways the fix can fail.

The implementer owns this list and the product. An independent author owns
the tests. Use invented tenants, invented accounts, a fake Graph
(`ENTRA_GRAPH_URL`, `ENTRA_ISSUER`) and disposable services. Run each case on
both builds (`main` and `release/react`). Keep a machine-readable report and
the exact command.

## What exists

- `server/integrationHealth/checks.pure.ts`: the verdict for one Graph
  answer, the email-sharing block, the deploy exit code and the share
  notice. It has no I/O.
- `server/integrationHealth/store.ts`: the last outcome of each check, in
  process memory, one entry per tenant in `ENTRA_TENANT_ID`.
- The startup email-proof refresh and each directory sync record the
  `GET /domains` read (`server/auth/graphEmailProofs.ts`).
- `GET /api/admin/integration-health`: instance admin, browser session only.
- `npm run check:integrations`: the deploy check. Exit 0 when every check is
  ok, 1 when one fails, 2 when none fails but one could not finish. It needs
  the server environment (`SOTAI_SECRET` included) but no database or Redis.
  The deploy pre-sync Job does not call it yet.
- The admin Access page shows **Integration checks** below **Entra sync**,
  on the People tab. On `main` it is a Foldkit view
  (`web/src/app/admin/integrationHealth/`) that the React Access page hosts
  until it is ported; on `release/react` it is
  `IntegrationHealthBlock.tsx`.
- `share_node` (MCP and REST) adds `notice` for an instance admin.
- The page and folder sharing dialog shows an instance admin a hint: on
  `main` the native dialog (`web/src/app/header/native/access*`), on
  `release/react` `NodeAccessDialog.tsx`. Only an instance admin's dialog
  reads the admin route.

## Verdicts

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| H01 | A `403` from `GET /domains` is recorded as ok or unknown. | State `failing`. The reason names `Domain.Read.All`. The fix is "Grant admin consent for Domain.Read.All on the app registration." |
| H02 | A rejected token request (`400` or `401` at the token endpoint) is recorded as a missing permission. | State `failing`. The reason says the client id, client secret or tenant id is wrong. The fix names `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` and `ENTRA_TENANT_ID`. |
| H03 | A transient answer (`429`, any `5xx`), a timeout or a refused connection is recorded as `failing`. | State `unknown`. Email sharing is not reported as blocked. |
| H04 | A `200` with a body that is not a domain list is recorded as ok. | State `unknown`. |
| H05 | A successful read after a failure keeps the old `failing` state. | The last outcome wins: state `ok`, reason and fix null, `checkedAt` is the new run. |
| H06 | A check that has not run since the server started reports ok. | State `unknown`, `checkedAt` null, reason says the check has not run. |
| H07 | One tenant's result is shown for another tenant. | One entry per configured tenant, in `ENTRA_TENANT_ID` order. A failure in tenant 2 leaves tenant 1 unchanged. |

## Recording

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| H08 | The startup refresh fails the domain read and records nothing. | After start with a fake Graph that answers `403`, the admin route reports `failing` for that tenant. |
| H09 | A directory sync that reads `GET /domains` does not update the check. | A sync with linked Microsoft accounts records the outcome of its domain read, ok or failing. |
| H10 | A failing record writes no error-level log line, or a line an alert cannot match. | Each failing record writes one `console.error` line that starts `[integration-health] failing:` and holds the label, reason and fix. |
| H11 | A reason, fix, label or log line holds a secret or directory data. | No client secret, token, tenant id, domain name, user id, email or Graph response body. A tenant is named by its position only. |
| H12 | Recording the check changes email trust. | The email-proof results are the same as before the change for every case in `e2e/email-trust`. `server/authorization/emailTrustDecision.pure.ts` and `authz/` are unchanged. |

## Admin route and page

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| H13 | A person who is not an instance admin reads the route. | `403`. No check state in the body. |
| H14 | An API token, OAuth token, Entra token or run grant reads the route. | Refused, also for an admin's token. The route is cookie-only. |
| H15 | The route calls Graph. | The route reads memory only. A fake Graph sees no request when the route is read. |
| H16 | Without Entra configuration the route fails or invents checks. | `200` with an empty list and `emailSharing: true`. The page shows no **Integration checks** section. |
| H17 | The page hides a failing check, or shows no fix. | A failing check shows **Failing**, the label, `Domain.Read.All`, the reason and the one-line fix, next to **Entra sync**. |

## Deploy check

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| H18 | `npm run check:integrations` exits 0 while a check fails. | Exit 1. The output names the missing permission and the fix. |
| H19 | The deploy check exits 1 on a Graph outage. | Exit 2 when no check fails and one is `unknown`. |
| H20 | The deploy check needs a database or Redis. | It runs with the server environment and no reachable database or Redis. |
| H21 | Without Entra configuration the deploy check fails. | Exit 0 and one line that says nothing is configured. |

## Sharing

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| H22 | A non-admin learns the configuration state through `share_node` (MCP or REST). | With the check failing, a non-admin's result is byte-identical to the result with the check ok: no `notice`, the same `no such user`. |
| H23 | An instance admin gets no explanation for an unresolved email. | With the check failing and at least one email returning `no such user`, the result has `notice`. Each entry keeps its `no such user` result. |
| H24 | The notice appears when it does not apply. | No `notice` when the check is ok or `unknown`, or when every unresolved person was given by username. |
| H25 | The notice changes a write. | Grants and revocations are the same with and without the notice. |
| H26 | A non-admin sees the dialog hint or triggers the admin route. | No hint, and the browser sends no request to `/api/admin/integration-health`. |
| H27 | An instance admin sees no hint in the sharing dialog while the check fails. | The dialog shows that sharing by email is unavailable and where the fix is. No hint when the check is ok or `unknown`. |
| H28 | A failing check removes the pod from service. | `/api/health` and readiness are unchanged by any check state. |

2026-11-14 Sotai rename: Current MCP tool names: `sotai_share_node`. Historical text above is unchanged.
