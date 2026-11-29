# Instance theme report

Status: complete. The final theme gate passes; regression checks pass with
independent coordinator approval for R3.
The independent gate through `9b22c6d` is merged. Runtime source: `f553c2c`.
Executor: GPT-6 Astra, high effort. No delegation.

## End checks

| Check | Result |
|---|---|
| `npm run typecheck` | PASS, tsrs for runtime `f553c2c` |
| `npm test -- --maxWorkers 2` | PASS at `043b3a9`: 5,259 passed; two pre-existing skips |
| `npm run build` | PASS through the theme gate |
| Docker build and both `deploy/smoke.mjs` variants | PASS at `f553c2c`, final R4 |
| Custom logos, favicon and font | Gate byte and font checks pass |
| Helm render and Compose configuration | PASS; no live deployment |
| `npm run gate:theme` | 228 PASS at `247561f`; zero RED, harness or budget errors |
| `npm run gate:theme -- --regressions` | 10 PASS; R3 approved independently; no product or harness failure |
| Chromium board contrast regression | Failed before fix; passes after fix in both modes |

The earlier full suite passed 456 files. One existing file and two existing
tests remain skipped. This change added no skip and increased no timeout.
The final R2 suite passed 5,260 tests in 457 files, with the same two skipped
tests and one skipped file. Its runtime-error receipt is empty.

## Rewritten tests

The coordinator approved these literal-only brand and palette changes for ADR 0013.
All other assertion text stays unchanged. The first focused run failed eight
brand checks before these edits; 46 checks passed. Its log is
`artifacts/theme-implementation/brand-before.log`.

| File and line | Old assertion or lookup | New assertion or lookup |
|---|---|---|
| `server/pageMeta.test.ts:51` | `expect(html).toContain('<meta property="og:site_name" content="Folio" />');` | `expect(html).toContain('<meta property="og:site_name" content="Sotai" />');` |
| `server/shareMeta.test.ts:55` | `expect(html).toContain('<title>Q3 Roadmap · Folio</title>');` | `expect(html).toContain('<title>Q3 Roadmap · Sotai</title>');` |
| `server/shareMeta.test.ts:87` | `expect(html).toContain('<title>&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; · Folio</title>');` | `expect(html).toContain('<title>&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; · Sotai</title>');` |
| `web/src/app/onboarding/Onboarding.test.tsx:123` | `await screen.findByRole('heading', { name: 'What you can do in Folio' });` | `await screen.findByRole('heading', { name: 'What you can do in Sotai' });` |
| `web/src/app/onboarding/Onboarding.test.tsx:125` | `expect(document.body.textContent).not.toMatch(/Folio AI&#124;assistant&#124;agent/i);` | `expect(document.body.textContent).not.toMatch(/Sotai AI&#124;assistant&#124;agent/i);` |
| `web/src/app/onboarding/Onboarding.test.tsx:130` | `await screen.findByRole('heading', { name: 'Meet Folio AI' });` | `await screen.findByRole('heading', { name: 'Meet Sotai AI' });` |
| `web/src/app/onboarding/Onboarding.test.tsx:237` | `click('Go to Folio');` | `click('Go to Sotai');` |
| `web/src/app/public/PublicSiteView.test.tsx:162` | `const poweredBy = within(footer).getByRole('link', { name: 'Powered by Folio' });` | `const poweredBy = within(footer).getByRole('link', { name: 'Powered by Sotai' });` |
| `web/src/app/public/PublicSiteView.test.tsx:169` | `expect(screen.getAllByRole('link', { name: 'Powered by Folio' })).toHaveLength(1);` | `expect(screen.getAllByRole('link', { name: 'Powered by Sotai' })).toHaveLength(1);` |
| `web/src/app/public/PublicSiteView.test.tsx:173` | `expect(screen.queryByText('Log in to Folio')).toBeNull();` | `expect(screen.queryByText('Log in to Sotai')).toBeNull();` |
| `web/src/app/public/PublicSiteView.test.tsx:255` | `expect(sidebar().contains(screen.getByRole('link', { name: 'Powered by Folio' }))).toBe(true);` | `expect(sidebar().contains(screen.getByRole('link', { name: 'Powered by Sotai' }))).toBe(true);` |
| `web/src/app/public/PublicSiteRoutes.test.tsx:136` | `expect(within(side).getByRole('link', { name: 'Powered by Folio' }).getAttribute('href')).toBe('https://foliowiki.online');` | `expect(within(side).getByRole('link', { name: 'Powered by Sotai' }).getAttribute('href')).toBe('https://foliowiki.online');` |
| `web/src/app/properties/PropertiesPanel.test.tsx:167` | `expect(badge.getAttribute('title')).toBe('Written by another tool; Folio keeps it as is');` | `expect(badge.getAttribute('title')).toBe('Written by another tool; Sotai keeps it as is');` |
| `web/src/app/ui/NewVersionNotice.test.tsx:39` | `expect(screen.getByRole('status').textContent).toContain('A new version of Folio is available.');` | `expect(screen.getByRole('status').textContent).toContain('A new version of Sotai is available.');` |
| `web/src/app/admin/assistant/AssistantAnalytics.test.tsx:241` | `expect(within(row).getByText('2', { selector: 'span.bg-red-50' })).toBeTruthy();` | `expect(within(row).getByText('2', { selector: 'span.bg-danger-muted' })).toBeTruthy();` |
| `web/src/app/import/ConfluenceImportDialog.test.tsx:282` | `expect(rootRow?.className).toContain('bg-neutral-100');` | `expect(rootRow?.className).toContain('bg-surface-muted');` |
| `web/src/app/invites/AcceptInviteView.test.tsx:153` | `expect(continueButton.className).toContain('bg-neutral-900');` | `expect(continueButton.className).toContain('bg-accent');` |
| `web/src/app/invites/AcceptInviteView.test.tsx:155` | `expect(signOutButton.className).not.toContain('bg-neutral-900');` | `expect(signOutButton.className).not.toContain('bg-accent');` |
| `web/src/app/sidebar/PublishSpaceDialog.test.tsx:98` | `await screen.findByText('Point a CNAME to folio.example.com and route the host to Folio in your reverse proxy'),` | `await screen.findByText('Point a CNAME to folio.example.com and route the host to Sotai in your reverse proxy'),` |
| `web/src/app/sidebar/PublishSpaceDialog.test.tsx:105` | `const field = (await screen.findByLabelText('Address on this Folio')) as HTMLInputElement;` | `const field = (await screen.findByLabelText('Address on this Sotai')) as HTMLInputElement;` |
| `web/src/markdown/publicSite.dom.test.tsx:108` | `expect(container.querySelector('.folio-form-embed-segment')!.textContent).toBe('A form can be filled in inside Folio only');` | `expect(container.querySelector('.folio-form-embed-segment')!.textContent).toBe('A form can be filled in inside Sotai only');` |
| `web/src/app/auth/AuthProvider.publicRedirect.test.tsx:67` | `const LOGIN_TITLE = 'Log in to Folio';` | `const LOGIN_TITLE = 'Log in to Sotai';` |
| `web/src/app/assistant/AssistantSettingsModal.policy.test.tsx:72` | `expect(await screen.findByText('This instance uses a shared Folio AI key managed by an administrator.')).toBeTruthy();` | `expect(await screen.findByText('This instance uses a shared Sotai AI key managed by an administrator.')).toBeTruthy();` |
| `web/src/app/assistant/AssistantSettingsModal.policy.test.tsx:89` | `expect(screen.queryByText('This instance uses a shared Folio AI key managed by an administrator.')).toBeNull();` | `expect(screen.queryByText('This instance uses a shared Sotai AI key managed by an administrator.')).toBeNull();` |
| `server/mcpCases/cases1_0.ts:32` | `expect(client.getServerVersion()).toMatchObject({ name: 'folio', version: pkg.version });` | `expect(client.getServerVersion()).toMatchObject({ name: 'Sotai', version: pkg.version });` |
| `server/mcpCases/cases2_0.ts:102` | `expect(FOLIO_MCP_INSTRUCTIONS.slice(0, 512)).toContain('Folio is a team wiki');` | `expect(FOLIO_MCP_INSTRUCTIONS.slice(0, 512)).toContain('Sotai is a team wiki');` |
| `web/src/app/invites/AcceptInviteView.test.tsx:154` | `expect(signOutButton.className).toContain('border-neutral-300');` | `expect(signOutButton.className).toContain('border-border');` |
| `server/mcpCases/cases1_0.ts:32` (coordinator follow-up) | `expect(client.getServerVersion()).toMatchObject({ name: 'Sotai', version: pkg.version });` | `expect(client.getServerVersion()).toMatchObject({ name: 'sotai', version: pkg.version });` |
| `server/pageMeta.test.ts:46` | `expect(html).toContain('<meta property="og:image" content="https://wiki.example.com/og/og-folio.png" />');` | `expect(html).toContain('<meta property="og:image" content="https://wiki.example.com/og/default.png" />');` |
| `server/pageMeta.test.ts:53` | `expect(html).toContain('<meta name="twitter:image" content="https://wiki.example.com/og/og-folio.png" />');` | `expect(html).toContain('<meta name="twitter:image" content="https://wiki.example.com/og/default.png" />');` |

## Core checks

- `npm run typecheck`: passed with tsrs.
- `npm run build`: passed. Vite reports large chunks.
- Focused metadata, onboarding, public-page, property and version-notice tests:
  54 passed after the approved brand-literal changes.
- Direct loader and Fastify route checks: valid default and assets load;
  missing tokens, invalid colours, unknown keys, missing assets, markup names
  and insufficient contrast are rejected. Errors name the problem.
- Baseline metadata and colour-scheme tests: 12 passed before implementation.

Evidence is in `artifacts/theme-implementation/`. The core checks are not
independent acceptance. The earlier full suite passed on private Postgres and
Redis; final gate receipts below identify the later source that ran.

## First full suite

`DATABASE_URL="$THEME_TEST_DATABASE_URL" REDIS_URL=redis://127.0.0.1:6699 npm test -- --maxWorkers 2`
finished with 5,239 passed, 12 failed and two existing skipped tests.
All failures were obsolete brand or raw-colour expectations, including the
MCP default instruction template. The approved literal changes are listed
above. The MCP runtime now uses a name parameter in that template.
No test was deleted, skipped or given a longer timeout by this change.

## Literal replacement regression

The coordinator requested a unit regression for every affected renderer.
Eight cases failed before the fix: theme head, page metadata, share metadata,
PDF template fields and clipboard table cells. Each inserts dollar sequences
as data and checks rendered text or attributes. The PDF template also checks
that inserted placeholders are not expanded again. No test-only production
export or switch was added. The focused rerun passed 38 tests.

Evidence: `replacements-before.log`, `replacements-after.log` and
`replacement-audit-after.tsv` in `artifacts/theme-implementation/`.
Run `node artifacts/theme-implementation/audit-replacements.mjs` to repeat
the AST audit of production server and web source. The only remaining
non-function replacement argument is `INDENT_UNIT` in `gfm-table.ts`;
it is a fixed whitespace constant, not data. The audit includes JS, MJS,
TypeScript and TSX files. It excludes tests, fixtures and declarations.

## Container and browser checks

The rebuilt Docker image passed both the default-theme and custom-theme
smokes. Each container passed every `deploy/smoke.mjs` check: sign-up, page text,
attachment bytes, binary page bytes, access denial, PDF and WebSocket data.
The visible browser returned the title **Sotai** and heading **Log in to
Sotai**. Screenshot capture timed out; no visual screenshot pass is claimed.
The disposable browser tab was closed.

## Reproduce

Use a fresh disposable PostgreSQL database and Redis instance. Set
`THEME_TEST_DATABASE_URL` to that database URL, then run the full-suite
command above. Run `npm run typecheck` and `docker build -t folio:theme-check .`.
For the container smoke, configure the image with the disposable service
URLs, a test-only `FOLIO_SECRET`, `PUBLIC_URL=http://localhost:5199`, and
`FOLIO_BOOTSTRAP_ADMIN_EMAIL=theme-admin@example.com`. Bind host port 5199
to container port 4870, then run:

```sh
node deploy/smoke.mjs http://localhost:5199 theme-admin@example.com
```

Use a new database for each smoke. For the custom case, mount
`artifacts/theme-implementation/custom-theme` read-only at
`/app/instance-theme` and set `THEME_FILE=/app/instance-theme/theme.json`.
The fixture contains the valid custom palette, both logos, favicon and font.

The final logs are `full-test-final.log`, `docker-build-final.log`,
`smoke-final-default.log`, `smoke-custom.log` and `custom-readback.log`
under `artifacts/theme-implementation/`. `helm.yaml` records the rendered
ConfigMap volume, read-only mount and `THEME_FILE` value.

## Cleanup and hand-off

The three implementation containers, their anonymous data volumes, the
implementation network and both implementation images were removed.
The root test `data/`, stale `web/dist/` and temporary conversion scripts
were removed. The browser tab was closed. No OrbStack release or port-forward
was changed. No push or history rewrite was performed.

The coordinator-owned worktree and unmerged branch `feat/theming` remain
for integration. The dependency cache and requested run evidence remain there.
`e2e/theme/` source changed only through coordinator-approved gate merges,
through `9b22c6d`. The runner writes the tracked case reports. This
implementer did not edit gate source. The fixed white SVG rasterizer canvas
is an exact content exception in the merged contract.

## Stable MCP identity

The coordinator chose the stable MCP server id `sotai`. The server title
and instructions use the configured product name. The updated identity
assertion failed before the local fix. Its before/after logs are in
`artifacts/theme-implementation/mcp-id-before.log` and `mcp-id-after.log`.

## First independent theme run

Source `c71a197`. Command: `npm run gate:theme`. Exit 1. The receipt is
`e2e/theme/artifacts/1793009282933-3996/results.json`: 184 PASS, 44 RED,
zero harness, prerequisite or budget errors. Cleanup completed.

The grid library still supplied black cell text. JavaScript set the active
palette too late for live system changes. The Open Graph URL retained the
old product name. These are product fixes. The coordinator confirmed that
root SVG containers do not paint their computed fill, and that the observer
must wait for existing colour transitions. The gate author owns those fixes.
Public browser titles and `og:site_name` retain the owner's page and site
names, as the coordinator corrected on 2026-10-26. The temporary public
metadata change was removed and its existing assertion restored unchanged.

## Board toolbar contrast

Screenshot review found that the root `--button-color` override assigned
accent text to surface buttons. The library uses this variable only for
its collaboration button. Remove the root override so toolbar buttons use
the library's `--color-on-surface` fallback, mapped to theme foreground.
`node scripts/check-board-theme.mjs` failed before this fix in both modes
and passed after it. The check renders the shipped library CSS in Chromium.
Logs: `artifacts/theme-implementation/board-contrast-before.log` and
`board-contrast-after.log`.

## Public identity rerun

The run at `167c4ff` passed all 228 cases under the first public metadata
rule. Its receipt is `e2e/theme/artifacts/1793010371524-94817/results.json`.
The coordinator then restored owner metadata. The run at `660e7e7` returned
223 PASS and five RED, with no harness errors and complete cleanup:
`e2e/theme/artifacts/1793010777612-65264/results.json`.

Four public checks matched `folio-bg-yellow` in the preserved page excerpt.
The neutral fallback image alt also contains its theme name. The coordinator
has the evidence for the content comparator and public fallback image rule.
One C1 table wait timed out. All four C1 cases passed unchanged in the final
full rerun.

The coordinator chose site-owned fallback image alt text. The new
`server/pageMeta.public.test.ts` failed before the change and passed after it
for both plain shells and resolved page metadata. Existing custom-image alt
text remains the page title. The focused metadata run passes eight tests.
Evidence: `public-alt-before.log` and `public-alt-after.log`.
The first regression invocation was stopped during OCR setup to apply this
change before collecting final receipts. Its cleanup completed; its BUDGET
results do not count as passes.

## Final regressions and R3 approval

Source: `f553c2c`. Command: `npm run gate:theme -- --regressions`.
Receipt: `e2e/theme/artifacts/1793011452466-17233/results.json`.
The command exited 1: 10 PASS, one R3 PREREQUISITE-RED, zero RED,
HARNESS_ERROR or BUDGET. Cleanup completed and root test data is absent.

R1 passed all five child gates: OCR 20/20, content-layer23 including the
five-minute database outage and real timer checks, HTTP authorization
3,251/3,251 executed comparisons, offline IDs 17/17 and sign-in 67/67.
The authorization gate reports 727 cases not run; these remain untested.
R2 passed 5,260 tests with two existing skips and no runtime errors.
R4 built the image and passed every deploy smoke step with both default and
mounted custom themes. R5 found no raw UI chrome colours.

On 2026-10-26, the coordinator independently reviewed the full changed-test
diff from `8f2ae74` to `f553c2c` and approved R3. Every modified original
assertion changes only an approved literal and appears in **Rewritten tests**.
`publicSeo.test.ts` is unchanged from baseline. No test was deleted, skipped,
focused or given a longer timeout. New test files are additions.
The original automated prerequisite remains in the receipt. Review inputs:
`e2e/theme/artifacts/1793011452466-17233/R3-review.json` and
`e2e/theme/artifacts/1793011452466-17233/R3-changes.patch`.

## Final theme acceptance and cleanup

Source: `247561f` (runtime unchanged from `f553c2c`). Command:
`npm run gate:theme`. Exit 0. Receipt:
`e2e/theme/artifacts/1793014537909-64426/results.json`.
All 228 cases pass, with zero RED, prerequisite, harness or budget errors.
This includes the corrected public identity checks and all four unchanged
C1 content-palette cases. Screenshots and computed styles are in that folder.

The preceding setup attempt refused the web build retained by the offline-ID
regression. Receipt `e2e/theme/artifacts/1793014411074-39567/results.json`
records that harness error; it ran no product case. The output belonged to
this run and had no open file users. It was removed before the final rerun.

Final receipts confirm cleanup and absent root test data. No theme test
container or tagged image remains. The gate removed its web build, private
volumes, networks and generated theme fixtures. Run evidence and the existing
dependency tree remain in the coordinator-owned checkout. No release,
port-forward, push or history rewrite occurred.
