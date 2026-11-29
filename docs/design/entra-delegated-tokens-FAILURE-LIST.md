# Entra delegated tokens failure list

Date: 2026-11-03. Status: proposed acceptance contract.

Use the [design](entra-delegated-tokens.md) as ground truth. An independent
author derives and writes the checks before product code changes. This
document holds no tests and claims no result. Each row is one failure; the
required result is observable at `/mcp`, the other surfaces, or the
authorization audit. Use invented people, tenants and page text.

## Token check

| ID | Failure trigger | Required result |
| --- | --- | --- |
| E01 | Signed by a key outside the published key set, or `alg` other than RS256 | 401 |
| E02 | Issuer other than `ENTRA_ISSUER` (including the v1 issuer) | 401 |
| E03 | Audience other than `ENTRA_API_AUDIENCE` or `ENTRA_CLIENT_ID` | 401 |
| E04 | `tid` outside `ENTRA_TENANT_ID` | 401 |
| E05 | `azp` outside `ENTRA_DELEGATED_CLIENT_IDS` | 401 |
| E06 | No `scp`, an app-only token with `roles`, or `scp` without a Sotai scope | 401 |
| E07 | Expired, or not yet valid beyond five minutes of skew | 401 |
| E08 | `ENTRA_DELEGATED_CLIENT_IDS` empty | Every Entra token gets 401 |
| E09 | The key set cannot be fetched | 401; the next call after recovery succeeds |

## Identity and rights

| ID | Failure trigger | Required result |
| --- | --- | --- |
| R01 | `oid` with no Sotai account | 401 |
| R02 | The person is disabled, or later disabled | 401 from then on |
| R03 | `Folio.Read` and a write tool | Refused as for a read-only token; nothing written |
| R04 | `Folio.Write` and a page the person may not read | The page is not listed, searched or read |
| R05 | Two people through the same app | Each sees only what that person may see |
| R06 | An administrator revokes the agent for one person | That person's next call is refused; the other person's calls still work |
| R07 | The same app and person call again | The same agent principal; no second one |

## Surfaces

| ID | Failure trigger | Required result |
| --- | --- | --- |
| S01 | A valid Entra token on a REST route, the socket, or share-link revoke | Refused as without a credential |
| S02 | A valid Entra token and a session cookie on `/mcp` | Judged by the token alone |
| S03 | A token with a Sotai prefix that is also a valid JWT shape | Checked only as a Sotai token |
| S04 | A PAT or Sotai OAuth token after the change | Works as before |
