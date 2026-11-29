# Foldkit combined browser and HTTP rerun

Topic: `effect-folio-foldkit-frontend`

Run date: 2026-10-29. Each command runs once at
`9dfbdab1e64d47ff1f48f33c39e00ac8f756554f`. No product, test or harness fix
occurs during either run.

| Gate | Exit | Result |
|---|---:|---|
| `npm run gate:onboarding` | 1 | 209 PASS; one HARNESS_ERROR; one NOT RUN; 211 selected |
| `npm run gate:authz-http` | 0 | 3,253 agree; zero mismatches; 771 not run |

Onboarding starts with a clean tracked tree. HTTP starts with only
onboarding's generated `report.md` dirty. Product and gate source remain
unchanged through both runs.

## Failure classification

The failed onboarding result stays failed. The run has **one harness error**,
**zero product failures**, and **zero environment failures**. One widget case
is explicitly **NOT RUN** because its fault prerequisite is unproven.
The runner labels generic Playwright assertion errors as HARNESS_ERROR.
The classification below also checks the source and captured state.

| Finding | Scenario | Class | Cause and evidence |
|---|---|---|---|
| G3-01 | S3A1-62 Settings teardown and detached focus | Harness | `e2e/onboarding/root-context-acceptance.ts:61` waits for an Email field after logout. The fixture page belongs to a published space. The guest gate correctly opens its public page. Screenshot `screens/129-failure.png` shows the public page and **Sign in**. The later detached-focus assertions do not run. |
| G3-02 | S3A2-126/128/129 widget release failure and Reload | Harness prerequisite; NOT RUN | The existing DOM-removal fault does not prove rejection of the tracked widget release. The original Reload assertions remain in the registered case. `e2e/onboarding/session-acceptance.ts:193`. |

For G3-01, `e2e/onboarding/root-acceptance.ts` publishes the fixture space.
`web/src/app/auth/AuthProvider.tsx:139` removes `signin=1` after authentication.
The guest gate at `AuthProvider.tsx:112` probes the published route and
redirects it to the public page. A login-only locator cannot certify teardown
on that destination. The new local DOM scene separately passes retirement
with an open Settings dialog and verifies zero calls to its detached trigger.
This is local scene evidence, not a passing browser teardown result.

## Passing coverage

| Phase | Result |
|---|---|
| Repository and first-run/import phases | 27 PASS, including all 16 first-run cases |
| Import report | 26 PASS |
| Populated instance | 65 PASS |
| Trash | 26 PASS |
| Root | 54 PASS; one harness error |
| Session | 11 PASS; one NOT RUN |

The two prior product failures now pass in the real browser:

- Settings keeps the active editor and returns focus after Escape, Close, and backdrop click.
- Both shipped UI bundles reach React and the native Trash page without replacing the editor.
- Four new language races pass with real server profile responses and held preference writes.
- Those races cover read-before-choice, read-during-write, write-before-stale-read, and failed-write orders.
- Each held profile read carries a real name marker that must reach the menu before language assertions.

All seven corrected harness setups from `020a8b65` pass. This closes G2-01
through G2-09 as executed browser failures. G2-10 remains NOT RUN.
The board test reaches its second private load and passes its real 401 case.
Both memory-only Retry and Discard tests pass. Their prerequisite receipts
record two storage failures, one blocked reconnect, and closed sockets at the
actual `/collab/<pageId>` URL. Their server checks prove that the edit is not
saved. The Discard case includes its page-count confirmation assertions.

Before these gates, the independent test-only commit adds four passing DOM
focus scenes and eight passing shipped-root language stories. Both
`npm run typecheck` and the browser-module `tsrs` check exit 0. Their logs and
receipt are included in this archive. The stories also cover overlapping
choices, a failed write followed by a new session, and a later profile choice.

The HTTP gate uses eight generated sequences, closed cases, and Bend 2.0.36.
All 3,253 executed comparisons agree across 79 server resets. Its 771 not-run
cases need kernel-internal/live-session operations or another surface. The raw
report retains every exclusion reason. HTTP PASS does not certify those cases.

## Artifacts and cleanup

The [machine receipt](gates-3.receipt.json) records both invocations, exact
sources, exit codes, raw statuses, classifications, queue times, and cleanup.
A manifest index linked 10 phase manifests; it stays with the receipts, outside the public tree.
The [complete artifact archive](receipts/gates-3-9dfbdab1.tar.gz) retains
288 raw files plus those manifests and their index. It includes every
screenshot, build/server log, HTTP/axe/layout result, captured gate source,
wrapper, cleanup record, local test log, and the sealing script.
Every archived file matches its SHA-256 manifest after compression.

Archive SHA-256: `30ec1ab9618fb48503aa5f99b20f71f45b9b2bcc368e213bb72d0a0ff3a811c6`.

Raw onboarding output remains at
`e2e/onboarding/artifacts/1793298821245-65685/`.
Frozen HTTP output and wrapper records remain at
`artifacts/foldkit-gates-3/20261029T1833Z/`.
Earlier HTTP artifacts remain in that directory's separate preserved backup.
They are excluded from this run's archive and totals.

Before each invocation, one background-style loop runs this predicate:

```sh
until ! docker ps --format '{{.Names}}' | grep -q gate; do sleep 30; done
```

Both gates remove their own Compose resources. Label checks confirm zero
containers, volumes, and networks for `sotai-onboarding-gate-65685-fcb7e6db`
and `sotai-http-gate-19962-ba3fe47f`. Temporary `data/` is absent.
The preexisting build returns to `web/dist`; all 465 original file hashes
match. No other agent's resource is removed. The shared worktree remains in use.

## Open work

- Correct G3-01's destination fixture or locator, preserve its detached-focus assertions, then rerun that browser case.
- Prove the widget's tracked release rejects before accepting its Reload behavior.
- Formal verification remains Astra's separate evidence and is not run or reviewed here.
