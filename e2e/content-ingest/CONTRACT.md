# Content ingest gate contract

This gate owns acceptance checks for layers 1, 3 and 4 of the
[design](../../docs/design/content-ingest.md). The operator decisions dated
2026-10-27 take precedence over the proposals above them.
The [mapping](FAILURE-LIST.md) names each selected failure row and each limit.
Layer 2 and layer 5 are outside this gate.

The gate imports no server, shared, or editor module. Requests reach the built
Linux app. Browser cases use Chromium with two separate authenticated contexts
where collaboration matters. SQL faults affect only the gate's private database.

## Choices the implementer must match

These choices fill observable gaps in the design. They are acceptance interfaces,
not claims that the product implements them today.

| Choice | Observable |
|---|---|
| Markdown start route | `POST /api/import/markdown`, multipart, described below. |
| Folder manifest | First field `manifest`; indexed file parts follow it. |
| Zip manifest | First field `manifest`; one `archive` file follows it. |
| Job source discriminator | `sourceKind: "markdown"` on the common job response. |
| Start retry | `retryKey` in the manifest, bound to the actual initiating actor. |
| Invalid input | Stable `reasonCode`, described below, beside the safe error text. |
| Report totals | `report.counts`, described below. Existing report arrays remain. |
| Report reasons | `reasonCode` beside each skipped or failed entry's `reason`. |
| Warnings | Existing job `warnings: string[]`, with safe visible descriptions. |
| Reading confirmation | Button **Edit to attach files**; click switches to Live edit. |
| Denied Reading action | Visible **You need edit access to attach files**. |
| Local upload state | One `data-testid="attachment-upload"` item per selected file. |
| Local actions | Named **Cancel**, or **Retry** and **Remove** after failure. |
| Offline upload | Visible **Connect to upload files**. |
| Import entry | **Space menu** contains menu item **Import Markdown**. |
| Import dialog | Dialog **Import Markdown**, described below. |
| Report skipped list | `data-testid="import-skipped"`, beside the existing failure list. |

## Existing routes

| Route | Use |
|---|---|
| `POST /api/spaces/:space/assets` | One `file`; optional `pageId` before the file. |
| `GET /a/:sha/:name` | Anonymous capability read; exact uploaded bytes and safe serving headers. |
| `GET /files/:space/:path` | Existing authorized logical file read in tree asset mode. |
| `GET /api/pages/:id` | Existing flat PageDoc, including `markdown`. |
| `PUT /api/pages/:id` | Existing `{markdown}` replacement. Fixture setup only. |
| `GET /api/import/jobs/:id` | Common job status and projected report. |
| `/import/:id` | Browser report page. |
| `/s/:space/p/:id` | Document in Reading, Live edit, or Source. |
| `/api/nodes/:id/restriction` | Existing restriction change. |
| `/api/nodes/:id/grants/user/:user` | Existing grant change. |

The gate uses existing sign-up, invite, user-administration and space APIs for
neutral fixtures. It creates no account through SQL. Instance-admin status alone
does not grant private-space access.

## Markdown start request

Folder input sends this JSON as the first multipart field, named `manifest`:

```json
{
  "kind": "folder",
  "name": "Notebook",
  "targetSpace": "handbook",
  "targetPath": "",
  "retryKey": "<actor-local unique key>",
  "files": [
    { "path": "guides/setup.md", "size": 19, "field": "file0" }
  ]
}
```

Each `field` names exactly one following file part. The manifest path carries
the browser's relative path. Multipart filenames carry no authority or hierarchy.
Repeated manifest fields, repeated file fields, missing bytes, unknown parts and
size mismatches return `400`, with `reasonCode: "invalid_manifest"`.

Zip input uses `kind: "zip"`, omits `files`, and sends one `archive` part.
The other manifest fields are identical. The filename does not select a server
path. All caller-controlled paths are validated before publication.

An admitted start returns `201` with the common job id and status. A retry with
the same actor and retry key returns `201` with that same id. A different manual
retry key creates a fresh root. A concurrent distinct job returns `409`.
No receipt requires the complete archive to finish conversion before start returns.

An invalid input may fail synchronously or end an admitted job as `error`.
Both paths must expose the same reason code. Failed preflight creates no root,
page, asset metadata or permanent blob. Private scratch is removed on failure.

| Input failure | Reason code | Synchronous status |
|---|---|---|
| Unsafe original path, encoded traversal | `invalid_path` | 400 |
| Duplicate, canonical, case, or file/directory collision | `path_collision` | 400 |
| Corrupt, encrypted, unsupported zip or symlink | `invalid_archive` | 400 |
| Observed byte, ratio, entry, page, or path limit | `limit_exceeded` | 400 or 413; transfer-byte excess uses 413 |
| Inconsistent multipart manifest | `invalid_manifest` | 400 |
| Reserved destination | `reserved_destination` | 400, 403, or hidden 404 |
| Another active import | `busy` | 409 |
| Restart interruption | `interrupted` | Terminal job error |

The design fixes 50 MiB compressed zip input, 250 MiB aggregate input or expansion,
5,000 entries, 2,000 Markdown files, 1 MiB per Markdown file, 50 MiB per attachment,
1,024 UTF-8 path bytes, 32 components, and 100:1 expansion.
MiB means 1,048,576 bytes. Bounds are inclusive. Metadata cannot replace observed
byte counting. A bad guard must not hide another bad guard: rejection cases check
their reason code and require a valid positive import first.

## Reports under D6

The common job retains its existing fields. A Markdown job adds `sourceKind`.
The report projection contains exactly these fields:

```text
imported: [{id, title, url}]
skipped:  [{title, reason, reasonCode}]
failed:   [{title, reason, reasonCode}]
counts:   {imported, skipped, failed, attachments, bytes}
```

The first three counts equal their array lengths. `attachments` counts distinct
referenced source files accepted by the job. `bytes` counts their accepted bytes.
The operational source map never appears in GET responses. No new source paths,
asset hashes, capability URLs, page bodies, input bytes, raw credentials or stack
traces appear in a report. Existing imported-page URLs and safe title labels remain.
Warnings remain outside `report`, in the existing job `warnings` array.

Stable entry reasons used by this gate are `parent_failed`, `unreferenced_file`,
`limit_exceeded`, and safe reason codes for conversion or attachment failures.
An ordinary failed page leaves independent pages eligible. An authorization
failure stops the job. An interrupted job uses `status: "error"` and
`reasonCode: "interrupted"`; committed page/report pairs remain readable.

Report readers are the creator and instance admins. For anonymous or unrelated
callers, an existing id and a missing id have the same status and safe JSON body.
Report access does not grant page access.

The report page retains `import-imported-count`, `import-skipped-count`,
`import-failed-count`, `import-failures`, and `import-pages` from the onboarding
contract. The new `import-skipped` list shows each skipped title and reason.

## Browser observables

Reading checks dispatch file clipboard or drag events in Chromium. Drop targets
are the rendered paragraph, image, reading container padding and a table cell.
The event must be cancelled. Before **Edit to attach files**, the gate observes
no asset request and unchanged page text. The action then uses the existing
upload endpoint, inserts the final reference, and preserves the H1.

The file clipboard case supplies a real browser `File` and `DataTransfer`.
It checks the handler when the browser exposes a file item. It does not claim
that every OS clipboard supplies one. Synthetic browser events are not proof
of an OS file manager's native drag navigation.

Live edit and Source checks observe real multipart requests and require the
current page id before the file. Duplicate file-plus-HTML clipboard data must
produce one image upload. Yjs checks use separate browser contexts and server
readback. A held request permits remote typing, cancellation and late responses.
Progress and pending identities remain local. The peer and page readback must
contain final references once, with no file bytes or temporary markers.

The import dialog has a **Destination space** combobox, **Choose folder**,
**Choose zip**, and **Import**. Import is disabled until input is selected.
`attachment-policy` states that anyone with the link can read retained bytes.
`markdown-folder-mapping` describes the fresh folder.
`markdown-import-limits` lists the fixed limits. Zip remains available when
folder selection is unavailable. The UI checks inspect this choice and preview;
the API checks own manifest transfer and conversion.

## Faults, receipts and scope

`J04` uses a deferred constraint trigger on the private `page_content` table.
`J05` holds a target-only advisory lock inside a real page commit. It observes
the blocked database transaction before killing only the gate app container.
It then reads committed results and the interrupted report after restart.
These are external database faults, with no product hook.

Each run writes `results.json`, HTTP status/hash receipts, source hashes, fixture
self-checks, command exit codes, uptime samples, browser screenshots and traces.
Archive fixture self-checks use the standard CRC-32 check vector and independently
decode stored and deflated positive fixtures with JSZip.

`RED` is an observed product mismatch. `PREREQUISITE-RED` means the named product
entry point or required local upload state is absent. `HARNESS_ERROR` means setup,
the fixture or an unexpected runner error failed. A missing route never becomes
a passing security rejection. A timeout reruns unchanged once and records uptime.
The final receipt records private Compose cleanup. Exit 1 means product RED;
exit 2 means a gate error; exit 0 requires every selected case to pass.

The mapping states partial row coverage. These runtime checks do not claim Bend
proof, TLA+ proof, S3 acceptance, live deployment acceptance, or human acceptance.
