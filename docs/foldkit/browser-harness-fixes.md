# Foldkit browser test corrections

The first gate result is preserved in commit `63d258b`.
The independent author corrected 14 browser scenario instances in six test files.
No product file changed in this correction.

## Verification

- Focused Vitest: 231 PASS, zero failures, exit 0, across 21 files.
- `npm run typecheck`: exit 0.
- Separate tsrs check of the report, trash and root browser modules: exit 0.
- Registration: 24 report, 26 trash and 50 root scenarios remain.
- Browser rerun: **NOT RUN**. The coordinator released Docker and requires a new slot.

These local checks establish compilation and retain the existing local tests.
They do not establish that the corrected browser scenarios pass.
The [correction receipt](browser-harness-fixes.receipt.json) records each scenario, file hashes and check results.

## Corrected scenarios

| Scenario | Correction | Preserved check |
|---|---|---|
| Report logout with a held poll | Sign out through the real server, confirm 401, then notify the existing auth-refresh event. | Auth withdrawal removes report data before the held response returns. Another user cannot read it. |
| TR-07/08 space filter | Anchor the Space label match. Type options also contain Space. | URL parameters, selected rows and Back restore the selected space. |
| TR-14/15 conflict restore | Select the retained sidebar button, then click it. | Toast href, returned path, cache refresh and real page URL use the restored page. |
| TR-14/15 space restore | Parse the real restore response. Use its returned space slug. | Toast, Open href and refreshed spaces contain the restored destination. |
| TR-01/04 late restore | Read the new page ID from the server response before holding browser delivery. | The mutation commits before unmount/logout. Its late result cannot enter the next session. |
| S3A1-02/18/23 page and folder links | Give the fixture its intended H1. Keep Route heading as H2. Click the retained folder-row button. | Deep link, query, existing hash, reload, body and actual page destination remain checked. |
| S3A1-03/04/38 signed-in invite | Expect the existing identity, Continue and Sign out controls. | The invite stays outside private auth gating, sidebar and events. |
| S3A1-05 forbidden remembered space | Remember the private second space. Confirm the viewer cannot list it. | An allowed remembered space opens. A forbidden one selects the allowed fallback. |
| S3A1-03/23/29 empty folder | Click the main list's Guides button. | The retained folder view, shell, destination URL and heading remain checked. |
| S3A1-23/27/30 metadata | Fix the shared H1 fixture and match Properties with its count. | Current title and properties appear. Native navigation removes the old properties control and panel. |
| S3A1-49 tree events | Select the real sidebar button, then click it. | A server-created page arrives through events after native navigation and opens the right URL. |
| S3A1-21/26/28 settings | Select Live edit. | Theme, width, editor identity, content and Escape focus restoration remain checked. |
| S3A1-25/26/30 locale en | Select Live edit, wait for its editor, and use `/api/me/preferences` for cleanup. | Editor identity/content, locale, query/hash and native trash translation remain checked. |
| S3A1-25/26/30 locale uk | Apply the same correction. Keep both test and cleanup errors if both fail. | The same locale contract runs from the installed build's language bundles. |

The bare report has no User menu. Its test does not leave the report before auth withdrawal.
The auth-refresh event causes the shipped AuthProvider to fetch real server state.
This checks withdrawal after server logout. It does not check a nonexistent report logout control.

Retained navigation buttons have no `href`. Their corrected checks click them and assert the real destination URL.
Native anchors still have href assertions. No assertion is skipped or made optional.

## Gate evidence retained

The first onboarding run remains 175 PASS, three product RED instances and 14 test errors after review.
The raw runner totals remain 175 PASS, seven RED and ten HARNESS_ERROR.
The [stage 3A1 receipt](stage3a1-acceptance.receipt.json) retains source revisions, artifact manifests and cleanup proof.
The authz-http run remains exit 0: 3,253 cases agree, zero mismatches, 771 not run.

The TR-21 retry and phone Empty trash accessibility assertions are unchanged.
Terra owns their product fixes. This correction makes no browser PASS claim for those fixes.
No Docker gate, container, build, server, watcher or worktree was started for these corrections.

[[effect-folio-foldkit-frontend]]
