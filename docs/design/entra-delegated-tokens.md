# Entra delegated tokens on `/mcp`

Date: 2026-11-03. Status: proposed. Decision: [ADR 0029](../adr/0029-external-agent-service.md), layer 1.

An external agent service calls Sotai's `/mcp` on behalf of a signed-in
person. It sends an Entra access token that Entra issued for Sotai's own
API, through the on-behalf-of flow. Sotai accepts it as a third credential
kind on the `mcp` surface. The call acts as an agent principal owned by
that person, never with more rights than the person.

## Credential

`server/auth/identity.ts` gains the credential kind `entraDelegated`. On the
`mcp` surface, a bearer token without the `sotai_pat_` or `sotai_oat_`
prefix is checked as an Entra access token:

1. Signature: a key from the JSON Web Key Set named by
   `${ENTRA_ISSUER}/.well-known/openid-configuration`. Algorithm `RS256` only.
2. Issuer: exactly `ENTRA_ISSUER` (v2.0 tokens; Sotai's API registration
   sets `accessTokenAcceptedVersion` to 2).
3. Audience: `ENTRA_API_AUDIENCE` (Sotai's application id URI) or
   `ENTRA_CLIENT_ID`.
4. `tid` is one of `ENTRA_TENANT_ID`.
5. `azp` (the calling app) is one of `ENTRA_DELEGATED_CLIENT_IDS`. An app
   not on the list is refused, even with a valid token.
6. `scp` holds `Sotai.Read` or `Sotai.Write`. `Sotai.Write` grants read and
   write. No delegated scope, or an app-only token (`roles`, no `scp`): refused.
7. `exp` and `nbf` with five minutes of skew.
8. `oid` maps to the Entra account (`accounts.provider_id = ENTRA_PROVIDER_ID`,
   `account_id = oid`) and its Sotai user. No account, a disabled user or
   the system user: refused.

A token with a Sotai prefix is never checked as an Entra token, and an
Entra token is never accepted on the `rest`, `socket` or `shareLinkRevoke`
surfaces.

## Agent principal

The first call from an app for a person creates an agent principal owned by
that person, as `mcpOAuthIdentity` does, bound under the agent key
`entra:<client id>:<user id>`, through the existing kernel command
`CreateAgent`. Its maximum is always 3. Each call is limited by the scopes of
its own token, so a person who switches between `Sotai.Read` and
`Sotai.Write` gets exactly what each token grants (decided 2026-11-03; the
test author found the switch undefined). The
kernel and its Bend model do not change. An administrator who revokes the
agent stops every later call from that app for that person.

`credentialStillValid` checks the token again, the same way, for the same
user and agent key.
Resolution retains the verified signing key with that identity and raw token.
Admission repeats the check with the local key and current configuration;
it never fetches discovery or JWKS under the authorization queue. The account
mapping and kernel revocation remain transaction-local checks (ADR 0021).
Discovery has a five-second timeout, including its response body.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `ENTRA_API_AUDIENCE` | empty | Sotai's application id URI. Empty: the audience must be `ENTRA_CLIENT_ID`. |
| `ENTRA_DELEGATED_CLIENT_IDS` | empty | Client ids of apps that may call `/mcp` on behalf of a person. Empty turns the credential kind off. |

`ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` and `ENTRA_ISSUER` keep their meaning.

## Proof

- Failure list: [entra-delegated-tokens-FAILURE-LIST.md](entra-delegated-tokens-FAILURE-LIST.md).
  An independent author writes the checks from it before product code.
- The gate signs tokens with the fake Entra key set (`e2e/entra/fakeEntra.ts`)
  and calls the real `/mcp` route.

## Changes outside the code

- `AGENTS.md`, invariant "MCP accepts personal access tokens and OAuth
  access tokens": add "and Entra access tokens for Sotai's API from an
  allowed app".
- `docs/MCP.md`: the third credential.
- IT: an application id URI and the delegated scopes `Sotai.Read` and
  `Sotai.Write` on Sotai's app registration, and permission for the agent
  service's app to request them.
