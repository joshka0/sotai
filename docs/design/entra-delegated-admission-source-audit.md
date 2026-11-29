# Entra delegated identity object audit

Date: 2026-11-16. Scope: every production TypeScript caller of
`credentialStillValid` and `credentialHolds` at product commit
`23e0cde659f2b82a4e32f243453b4116e6452b8c`.

The private weak maps require the identity object returned by resolution.
No production caller copies, spreads, clones or reconstructs an Entra identity
before credential revalidation. Each transfer request resolves a new identity;
it does not restore an identity object from the upload row.

## Direct callers

| Caller | Object path |
| --- | --- |
| `server/auth/identity.ts:credentialHolds` | Passes its `identity` argument directly to `credentialStillValid`. |
| `server/assetTransfer/session.ts:transferCaller` | `revalidate(identity)` passes its argument directly to `credentialStillValid`. |

## Write admission

| Caller of `credentialHolds` | Object path |
| --- | --- |
| `server/auth/writeAdmission.ts:admitCredentialWrite` | Reads `currentWriteCredential().identity` and passes that reference unchanged. |
| `server/routesAssets.ts:registerAssetRoutes` | Passes `request.identity` unchanged. `requireIdentity` obtains it from resolution through `applyIdentity`. Entra tokens are refused on this REST surface. |
| `server/markdownImport/routes.ts:registerMarkdownImportRoutes` | Passes `request.identity` unchanged. The protected REST scope uses the same `requireIdentity` assignment. |

`entraDelegatedIdentity` stores the grant against its newly created identity
and returns that same object. `credentialIdentity` and `resolveIdentity`
return it unchanged. `resolveIdentity` calls `bindWriteCredential(identity)`;
that helper assigns `current.identity = identity` without a copy.
`runWithWriteCredential` copies the headers, then stores the identity reference.
`registerWriteCredentialContext` passes `request.identity` directly.
`applyIdentity` assigns `request.identity = identity` directly.

`server/mcpRoutes.ts:resolveMcpCaller` projects user, scopes, kind and token id
for MCP tools. That projection never goes to `credentialStillValid`.
The request context retains the resolved object through `bindWriteCredential`.
`tokenCaller.buildServer` creates a `transferCaller` from headers and the
credential binding. Transfer operations then resolve their own current object.

## Transfer operations

`transferCaller.reauthenticate` calls `resolveIdentity(headers, 'mcp')`.
`currentIdentity` awaits that result, checks its kind, credential id and scope,
and returns the same object. `confirmIdentity` passes its argument unchanged
to `caller.revalidate`.

| Operation | Resolution and admission |
| --- | --- |
| `operations.ts:beginUpload` | The local from `currentIdentity(caller)` goes directly to `confirmIdentity`. |
| `operations.ts:writeChunk` | The local from `currentIdentity(caller)` goes directly to `confirmIdentity`. |
| `operations.ts:getUpload` | The local from `currentIdentity(caller)` goes directly to `confirmIdentity`. |
| `operations.ts:cancelUpload` | The local from `currentIdentity(caller)` goes directly to `confirmIdentity`. |
| `complete.ts:completeUpload` | `precheck` returns `{ identity, row }`. Destructuring retains the reference. Both `inQueue` calls pass it directly to `confirmIdentity`. |

`asset_upload_sessions` stores credential kind, credential id and user id.
No production path reconstructs an `Identity` from that row. A later request
uses `currentIdentity` and receives its own newly verified identity and key.

## Other references and limits

- `e2e/jwks-lock/repro.ts` passes the unmodified `resolveIdentity` result to `credentialHolds`.
- `server/expectedPrincipal.acceptance.credentials.test.ts` forwards the original arguments through its mock wrapper.
- `tla/expected-principal-writes/binding.ts` inspects the call AST; it does not call the verifier.
- Existing transfer test fakes can construct PAT identities. Their credential kind does not use the Entra weak maps.
- This audit checks source object lineage. Quail owns independent Entra runtime coverage, including separate requests and missing proofs.

Quail's five `server/auth/entraDelegatedAdmission.*.test.ts` files add 58
independent acceptance checks. Their constructed or copied identities are
intentional negative inputs. The three fixtures live under `e2e/jwks-lock/`,
as the parent approved, following the existing fake Entra fixture convention.
The production advisory inventory remains the frozen seven paths; the actual
`read_bindings` check passes all 28 bindings after integration.

## Governing records

- ADR 0021's credential transaction admission amendment keeps the original credential and the active write client.
- ADR 0029 and `entra-delegated-tokens.md` keep signature, claims, scopes, account mapping and agent ownership.
- MT11, commit `c623f2a7fd2913d71c32910719b30937bfaa9fed`, keeps raw credential validation under admission.
- The original Entra implementation is commit `2f2ecbafac65bbb057ddb285eb7849517684d323`.
- No affected function or admission helper has a `decided:` tag.
- `CredentialAdmission` and `OperationsFinish` retain their properties, bounds, mutants and coverage.

The parent reviewed the covered diff and approved rebinding on 2026-11-16.
Only signing-key network resolution moves outside admission. Admission still
uses current configuration, jose validation, current account mapping, owner,
credential id and scopes. `stillActive` remains inside the transaction.
No new pure authorization policy or Bend claim is introduced.

The MCP source diff from its old marker `9c964432528c6d4c8f29e6c135337d405d5c7f1b`
to the task base `d60680d56002faa71585cdd86dffc8788ffd12b8` changes only
`server/auth/entraAccountKey.ts` comments and `server/entraSync/directory.ts`
comments and error wording. Those edits change no modeled step.
Expected-principal's covered server files have no baseline diff from its old
marker `5171cc87f9a7edfa3baf6fb780148ac2d43ba188` to that task base.
