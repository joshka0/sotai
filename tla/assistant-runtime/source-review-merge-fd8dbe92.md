# Source review: merge of main into the production line at `fd8dbe92`

Reviewed source: `fd8dbe92`. Previous sync: `4d850cc`.
Command: `git diff 4d850cc HEAD` over the covered files of the verify skill.

## Verdict

The model still matches. No run state, admission, cache, switch, shutdown or
tool-write step changes. Of the 15 files that differ, 10 differ only by an ADR
number or comment.

## Real changes

| File | Change | Effect on the model |
| --- | --- | --- |
| `server/assistant/tools.ts` | `openAssistantTools` passes `assistant: true` to `buildFolioMcpServer`. The flag only narrows reads to granted access (`server/mcp/authorization.ts`: `grantedOnly`, `assistantRole`, `assistantPageRole`). | None. Tool write paths, scopes (`read`, `write`) and the run-write drain are unchanged. |
| `server/authorization/store.ts` | `BatchRefused` reason and `setMetadata`. `transaction` unchanged. | None. |
| `server/collab.ts` | Frame helpers move out. The upgrade handler records an admin content read. `persistDoc` is unchanged. | None. The audit insert is not a room or page write. |

## Checker result

Every instance passes (16), every mutant is caught (33), the bounds print.
`check.sh` exits 2 only because of an uncommitted edit that is not part of
`fd8dbe92`: `server/content/newTextPages.ts` (a new text page's identity row
takes the title from its text). This review binds the committed `fd8dbe92`.
Review that edit when it lands.
