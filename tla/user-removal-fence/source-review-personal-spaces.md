# Source review: personal spaces (JOS-38) against the user removal fence

Date: 2026-11-17. Reviewer: egret-effectfolio-sotai (the implementer). Branch `lfs/jos-38-39-sotai`, commit
`58408137`. ADR 0047 requires this check before personal spaces ship.

Status: source review only. The TLC rerun that moves the sync commit has not run: it is a heavy run and goes to the dev
box (operator rule 2026-11-17). The sync commit (`8d2e6bb2`) was already behind `main` before this change: 5 covered
files changed between it and `cea5db93`.

## Covered files this change touches

- `server/storage.ts`: `insertSpaceRow` writes `kind` and `owner_id`; new `createPersonalSpace`,
  `personalSpaceOwners`, `isPersonalSpace`, `spaceKinds`, and `kind` in the space select.
- `server/authorization/routes.ts`: `PUT /api/nodes/:id/publication` throws `personal_space` after the kernel applied
  `Publish`, inside the same authorization transaction, so the write rolls back.
- `db/migrations/082_personal_spaces.sql`: `spaces.owner_id uuid REFERENCES users(id) ON DELETE SET NULL`.

## Against the fence

- **Order.** `POST /api/admin/personal-spaces` runs each person in `S.transaction` (`server/authorization/store.ts:122`),
  which takes the authorization queue and `pg_advisory_xact_lock`. `removeUser` runs its writes in `S.transaction` too
  (`server/authorization/removeUser.ts:20`). So a hand-over and a removal of the same person never interleave.
- **A removed person gets no space.** The hand-over checks the kernel's `active` for the owner inside that transaction,
  before `CreateSpace`. Removal disables the user in the same queue (`removeUser.ts:61`), so after it commits the check
  refuses, and the transaction rolls back with no row.
- **A space made before removal.** Removal's kernel writes drop the person's grants, so the space keeps no manager,
  which rule 26 allows (ADR 0047, "Removed owner"). Removal disables the row and does not delete it, so `owner_id`
  stays. `ON DELETE SET NULL` applies only to a hard delete.
- **No new write after removal.** The new writes are inside the authorization transaction and are fenced like
  `CreateSpace` before them. The publication refusal adds no write: it rolls one back.

## Write fence (ADR 0014)

The hand-over follows ADR 0014 (`docs/adr/0014-user-removal-write-fence.md:24-31`): inside the authorization
transaction, after it entered the queue, it takes `SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE`
on the owner before any write, and refuses that person (`inactive`) when no enabled row matches. A first version of this
review argued the fence was out of scope; the coordinator (rowan, 2026-11-17) ruled that the record applies, and the code
follows it. Failure item S11 covers the race.

## Result

No change to the model's actions or properties is needed. Open: rerun `tla/user-removal-fence/check.sh` on the dev
box against the branch head, save the receipts, and move the sync commit, together with the drift that predates this
change.
