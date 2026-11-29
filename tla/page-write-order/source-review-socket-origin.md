# Socket Origin source review

Reviewed product: `d27cb73e4912fb7ffc4eada52b73ace236c8ab23`.
Previous binding: `9d1fbf03cc7756a01f9a6320b36ed88fba69a82b`.

The strict coverage comparison finds two changed product files. The table
reviews both. Every model, configuration, property, bound and mutant remains
unchanged.

| Changed site | Source behavior | Effect on the model |
| --- | --- | --- |
| `server/auth/socketPrincipal.ts:admitSocketOrigin` | Count raw Origin headers. Require one value equal to `authConfig().publicOrigin`. Otherwise send HTTP 403 and destroy the transport. | A refusal never starts a page operation. No identity resolution, room load, transaction or write occurs. |
| `server/content/collabUpgrade.ts:collabUpgradeHandler` | Call the Origin guard immediately after the path check. It precedes page lookup, identity resolution, principal comparison and seeding. | Accepted requests retain the existing lookup, principal check, seed, role recheck and connection order. `RoomOpenLoad` and publication remain unchanged. |

The shared guard also runs before identity resolution in
`server/notifications/socket.ts`. That endpoint does not write a page. The
Origin guard's parsing contract belongs to the independent expected-principal
gate. The page model does not prove that comparison.

The changed client metadata uses owner/page keys and stamped records. Yjs
storage uses a separate owner/page namespace. Those changes affect which
requests reach the server, not the modeled persistence steps. The independent
expected-principal model and acceptance gate own offline account isolation.

`WRITE_DEBOUNCE_MS = 800`, `VERSION_QUIET_MS = 90000`, and retry base/cap
2000/60000 remain unchanged. No new model constant is needed. All 75 covered
product paths remain in the strict comparison. Refused requests stay outside
the set of admitted operations. Existing fairness assumptions apply unchanged
to admitted work.

The baseline checks seven instances and catches all 19 mutants. It exits 2
for these two source changes. The receipt directory preserves its exact inputs
and logs. The synchronized full run exits 0 with identical model inputs. Its result is
`receipts/expected-principal-origin/final/result.json`.

## Separate credential-revocation counterexample

Sol reports EP-43: revoke a session after principal comparison but before the
create transaction. The server returns 201 and allocates both page rows.
`routes.ts` calls `actorFrom` in that transaction. `actorFrom` reconstructs the
kernel actor; it does not call `credentialHolds`. The three files in that path
are byte-identical between main `f655d92d` and `9d1fbf03`:
`server/routes.ts`, `server/authorization/identity.ts`, and
`server/authorization/resources.ts`.

This is a pre-existing product failure against the credential-admission
contract. No existing page-write-order property covers session revocation.
Keep the independent test RED. Do not interpret the page model's result as
proof of EP-43. The removed-user case returns opaque 404 without allocation;
Sol reports that case passing. The user-removal-fence coverage has no drift.

On 2026-10-30, the operator adds EP-43 to this branch. The next change must
add common credential admission and extend its ordering model. This receipt
checks only the H1/L1 product commit above.
