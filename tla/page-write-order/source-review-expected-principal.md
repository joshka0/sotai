# Expected-principal admission source review

Status: source review complete at `9d1fbf03cc7756a01f9a6320b36ed88fba69a82b`.
The final synchronized full gate exits 0 with one worker. All instances pass
and all mutants are caught. Final input hashes match the baseline.

The previous binding is `21c2431e4a294bc9742acec458c2b7fcc598e77f`.
Every model, configuration, property, mutant and bound stays unchanged.
The checker now uses one TLC worker and one GC thread on the shared Mac.

| Covered change | Source mapping | Effect on write order |
| --- | --- | --- |
| `server/collab.ts` | `attachToServer` still constructs and registers the WebSocket server. It passes the same private `ensureDocSeeded` function to `content/collabUpgrade.ts:collabUpgradeHandler`. | The upgrade callback and its frame handling move together. There is no new await, lock, document seed or write in the move commit `7ad794bf`. |
| `server/content/collabUpgrade.ts` | After cookie resolution, `admitSocketPrincipal` runs before `ensureDocSeeded`, `setupWSConnection`, session registration, access watching or application messages. | A refusal closes only the WebSocket transport. It never starts `RoomOpenLoad` or admits a room update. A matching request follows the same seed, role recheck and connection order. |
| `server/auth/socketPrincipal.ts` | Extract the header/query declaration and call the shared precondition. On refusal, send close 4409 without an application connection. | No page or room write, transaction or lock. |
| `server/auth/expectedPrincipal.ts`, `shared/expectedPrincipal.ts` | Parse, compare and return or throw a typed refusal. | Pure admission before the modeled protocol. It cannot bypass a row lock or publication step. |
| `server/index.ts`, `shared/ports.ts` | The server imports the unchanged port value from its own configuration module (`ba76d881`). | The default remains 4870. Startup, room initialization and shutdown order are unchanged. |

The original `ensureDocSeeded` still calls `initRoomSnapshot`. The row lock,
committed snapshot and seed rules remain in `RoomOpenLoad`. The room save owner,
flush retry, body/snapshot transaction, revision, explicit version, quiet timer
and publication code are unchanged. Structural writes retain their existing
authorization-tail order. The extracted handler receives the same functions
and registry used before the move.

Add the moved handler, its two admission adapters, the shared decision and port
module to coverage. Keep every existing product path and strict comparison.
The constants remain `WRITE_DEBOUNCE_MS = 800`, `VERSION_QUIET_MS = 90000`,
and retry base/cap 2000/60000. No model value changes.

A refused admission is outside the set of begun operations. Existing fairness
assumptions still apply to accepted work. This model does not prove user
identity, browser retirement, cross-tab transport or durable offline ownership.
The independent expected-principal model and acceptance gate cover the new
admission contract.
