# Foldkit browser and HTTP gate receipt

Topic: `effect-folio-foldkit-frontend`

Run date: 2026-10-29. The author runs each requested command once.
The author makes no product, test or harness fix during either run.

| Gate | Source at start | Exit | Result |
|---|---|---:|---|
| `npm run gate:onboarding` | `52754459dfdde45e4f4b15947dbf7ebf68f444f2` | 1 | 196 PASS; 2 raw RED; 8 raw HARNESS_ERROR |
| `npm run gate:authz-http` | `771bc69cb5a8fc55f0dc3845e0311286f972cc10` | 0 | 3,253 agree; zero mismatches; 771 not run |

The intervening commit contains formal receipts only. Product and gate sources
are identical between these revisions. Onboarding starts with a clean tracked
tree. HTTP starts with only onboarding's generated `report.md` dirty.

## Failure classification

The raw onboarding result remains failed. Classification identifies **two
product failures and eight harness failures**. No environment failure occurs.
The widget classification has an unproven prerequisite; it is not product acceptance.
The runner labels generic Playwright assertion errors as HARNESS_ERROR.
The classification below uses the source and captured state, rather than that label alone.

| Finding | Scenario | Class | Evidence and cause |
|---|---|---|---|
| G2-01 | Report owner/admin access and stranger denial | Harness | `import-report-acceptance.ts:48` expects 403. `server/confluenceImportRoutes.ts:54` intentionally returns 404 for another user's job. |
| G2-02 | Report late response after logout/user switch | Harness | `import-report-acceptance.ts:162` expects forbidden text. The later user's actual alert is **Not found.** Screenshot `017-failure.png`. Same server policy as G2-01. |
| G2-03 | Direct page/folder links | Harness | `root-acceptance.ts:60` visits literal `/d/Guides`. `server/authorization/resources.ts:75` stores a slug with an ID suffix. Screenshot `089-failure.png` shows the correct 404 for that nonexistent path. |
| G2-04 | Empty-folder route then folder click | Harness | `root-regressions.ts:24` waits for literal `/d/Guides`. Screenshot `113-failure.png` shows that the click opens **Guides** and its child page at the stored path. |
| G2-05 | One-shot editor state | Harness | `root-regressions.ts:96` invents navigation ID 9001. `fk/root/commands.ts:27` rejects IDs absent from the pending registry. Screenshot `125-failure.png` remains on Trash. |
| G2-06 | Settings close and focus | **Product** | Settings changes theme/width and preserves the editor. Escape closes the dialog, but **User menu** remains inactive. `root-context-acceptance.ts:34`; screenshot `128-failure.png`. |
| G2-07 | Ukrainian language switch | **Product** | The actual Settings language button is clicked. HTML `lang` and the visible UI stay English. `root-locale-acceptance.ts:22`; screenshot `131-failure.png`. |
| G2-08 | Memory-only Retry | Harness | The fault matches `/collab`, but Yjs connects to `/collab/<pageId>`. Transport remains available. The intended unsynced-memory state is not established. Screenshot `141-failure.png` shows completed logout. |
| G2-09 | Memory-only Discard | Harness | Same socket-path mismatch as G2-08. No discard eligibility or confirmation behavior is certified. Screenshot `142-failure.png` shows completed logout. |
| G2-10 | Widget failure then Reload | Harness prerequisite, unproven | The widget host is visible. The fixture patches one DOM removal but records no proof that the tracked unmount Promise rejects. Screenshot `143-failure.png` shows completed logout. Actual failed-unmount recovery remains unverified. |

Test paths in this table are under `e2e/onboarding/`. Product paths beginning
with `fk/` are under `web/src/app/`. Screenshot paths are relative to the raw
onboarding run's `screens/` directory. The JSON receipt preserves every full
scenario name, raw error, source reference and classification.

### Product traces

- **G2-06:** `web/src/app/ui/Modal.tsx:23` closes on Escape without a focus-restoration step.
  `web/src/app/auth/UserMenu.tsx:261` closes Settings without restoring its trigger.
- **G2-07:** `web/src/i18n/index.ts:98` changes the local language before the preference write settles.
  `web/src/app/fk/root/update.ts:218` publishes the locale change.
  Publication adds `ObserveSession` at `update.ts:47`.
  `web/src/app/fk/root/program.tsx:77` reconciles the stale English profile and changes the UI back.

### Recovery prerequisites

- The board case reaches its second private load, receives the real 401 and passes.
- Nine of the twelve session browser cases pass, including delayed socket close and Retry.
- Memory fault matching at `session-acceptance.ts:34` and `:45` misses the room suffix.
  `web/src/editor/collab.ts:148` supplies `pageId` to Yjs.
  `node_modules/y-websocket/src/y-websocket.js:405` appends that room to the URL.
- The widget host prerequisite passes at `session-acceptance.ts:212`.
  The local `failed` flag in the injected removal hook is not recorded or asserted.
  A DOM exception alone does not prove rejection of the tracked release Promise.
  React's production runtime routes commit errors through `onUncaughtError`.
  The run has no captured callback/rejection evidence to distinguish recovery from a missed failure.

## Passing scope and exclusions

The report phase has 24 PASS and two harness failures. Both new desktop/phone
error-and-warning cases pass. The trash phase passes all 26 cases. The root
phase has 45 PASS and five non-pass cases. The session phase has nine PASS and
three harness prerequisite failures. Other onboarding phases pass their 92 cases.

The HTTP gate runs the default eight generated sequences and closed cases.
It reports 79 server resets and uses Bend 2.0.36 for the kernel oracle.
Its 771 not-run cases include kernel-internal/live-session operations and
requests that its HTTP surface cannot express. The raw report lists every
reason. HTTP PASS does not certify those cases or the remaining browser recovery paths.

## Artifacts and cleanup

The [machine receipt](gates-2.receipt.json) records commands, exit codes,
queue times, sources, failure classifications and cleanup checks.
An artifact manifest index, kept outside the public tree, linked nine manifests,
grouped by gate phase. They hash every current-run artifact.
The [complete artifact archive](receipts/gates-2-5275445-771bc69.tar.gz) contains
the raw onboarding folder, all screenshots, build/server logs, sources,
HTTP/axe/layout receipts, the HTTP report and server log, and invocation metadata.
Every archived artifact is verified against the manifest after compression.

Raw onboarding output remains at
`e2e/onboarding/artifacts/1793294061627-67758/`.
The frozen HTTP output and wrapper records remain at
`artifacts/foldkit-gates-2/20261029T1714Z/`.
Earlier HTTP artifacts are preserved separately in that directory. They are
excluded from this run's archive and totals.

Before each invocation, a single background-style loop waits on this predicate:

```sh
until ! docker ps --format '{{.Names}}' | grep -q gate; do sleep 30; done
```

Both gates remove their own Compose resources. Label checks confirm zero
containers, volumes and networks for `sotai-onboarding-gate-67758-ae7558af`
and `sotai-http-gate-85333-6e16faa2`. Temporary `data/` is absent.
The preexisting `web/dist` is moved aside for onboarding and restored after
both gates. All 465 original file hashes match. No other agent's resource is removed.

## Open work

The coordinator assigns the two product failures and harness corrections.
G2-10 still needs proof of an actual failed widget release before Reload can
be accepted. G2-08/09 still need a proven unsynced-memory setup before Retry
and Discard can be accepted. This receipt contains no fix or rerun.
Formal verification remains Astra's separate evidence and is not reviewed here.

The later [harness corrections](harness-2.md) repair seven setups and mark
G2-10 **NOT RUN** with its assertions retained. Those edits do not change this
run's raw result or establish a passing browser rerun.
