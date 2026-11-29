# Source review: tasks branch merged at `21c2431`

Reviewed source: `21c2431e4a294bc9742acec458c2b7fcc598e77f` (merge of `main`
at content ingest into `tasks`). Previous sync commit:
`0386796cbe8addbe667996fd99f0d087bbbc29c9` (`tla/release-0386796-source-review.md`).

Coverage is all of `server`, `shared`, `db`, both package files and the two
transfer documents. From `0386796` to `21c2431`, 34 covered files change.
The documents and `package-lock.json` do not change.

## Covered changes

| Changed group | Refinement effect |
| --- | --- |
| `server/mcpRoutes.ts`: `runAsSaver(auth.user.id, ...)` around `server.connect` and `transport.handleRequest` | See below. No transfer action changes. |
| Task notices: `db/migrations/063_task_assigned_notifications.sql`, `server/tasks/assignments.ts`, `server/tasks/saveActor.ts`, `server/notifications/*`, `server/content/pageContent.ts`, `server/authorization/resources.ts`, `server/trash/restoreRows.ts`, `server/index.ts` | Page saves and page creation write notices in their own transaction. No transfer session, chunk, permit, blob, metadata or receipt row, and no advisory namespace. The migration number follows `061_content_ingest.sql`, which the bindings capture unchanged. |
| Page write extractions: `server/collab.ts`, `server/storage.ts`, `server/content/{derivedWrites,indexStamps,pageOrderIcon,roomMerge,roomText}.ts`, `server/pagePlainText.ts`, `server/properties.ts`, `server/tags/rename.ts`, `server/initialProperties.ts` | Body and index writers only. The asset transfer code calls none of them. |
| `server/auth/session.ts` | `effectivePageRole` takes a narrower entry type. No behavior change. |
| `shared/bases/*`, `shared/contracts.ts`, `shared/notifications.ts`, `shared/pageMoves.ts`, `shared/person.ts`, `shared/propertyTypes.ts` | Base grouping, property types and notice contracts. No ingest or transfer type changes. |
| Tests (`server/extractH1.test.ts`, `server/storage.test.ts`) and `package.json` (`gate:tasks`) | No product transition. |

## `runAsSaver` and the transfer binding

The model binds `mcpRoutes.ts` at one point: the whole-body limit applies
before any tool (`Decode.Receive`, `Finish` in the README action map). The
`bodyLimit` and the demo checks are unchanged and still run before
`reply.hijack()`.

`transferCaller(request.headers, auth.kind, auth.tokenId)` is still computed
once, before the server is built, and passed as `credential`. Its
re-authentication and revalidation callbacks are unchanged. `runAsSaver`
calls `AsyncLocalStorage.run` with the user id and returns the same promise;
the route awaits it as it awaited the two calls before. It adds no await
point, lock, transaction, queue entry or credential. Its only reader is
`tasks/saveActor.ts:saveActorId`, which `recordAssignments` uses to skip the
saver. The transfer tools never call `recordAssignments`.

So caller identity, admission, the store-before-metadata order, permits and
cleanup are unchanged. The transfer tools still run inside the same MCP
request, with the same credential.

## Conclusion

In sync. No model, property, mutant, bound, frozen capture or expected
value changes. `bindings.json` and `bindings.py` keep their
`061_content_ingest.sql` captures, which are still correct. No product bug.
