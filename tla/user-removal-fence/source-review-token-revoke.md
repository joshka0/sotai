# Source review: revoked API token row

Reviewed change: `server/auth/tokens.ts:revokePersonalToken` on branch `fix/revoked-token-leaves-list`.
Sync commit: unchanged. This review does not move it.

## The change

`revokePersonalToken` now deletes the `apikey` row after `RevokeAgent`, in the same authorization transaction, inside `withPersonalDataWrite(userId, ...)`. The delete filters on the token id and on `referenceId = userId`.

## Fence effect

- The lock order is the one `createPersonalToken` already uses: the authorization transaction, then the personal data fence.
- A delete cannot create the state that `NoPersonalRowAfterRemoval` forbids, because it adds no personal row.
- Before this change the revoke wrote no personal row. It now takes the fence, so a revoke that runs after the removal of its user is refused. The route already requires a live cookie session.
- No model, property, mutant or bound changes.

## What this review does not cover

The model was not run for this change, because no model input changed.

The source sync guard already exits 2 on `main` at `4866438a`. Covered files changed since sync commit `6b410ecf` by other merges, including `db/migrations/066` to `070`, `server/auth/betterAuth.ts` and `server/authorization/removeUser.ts`. Those files still need a rebind. This review covers only the change above.
