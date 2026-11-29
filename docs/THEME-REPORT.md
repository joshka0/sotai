# Instance theme report

Status: all eight review findings are fixed and verified. Runtime source is
`ea157fe`; the final commit only records evidence and documentation.
Initial acceptance and cleanup are in [the initial report](THEME-INITIAL-REPORT.md).
The review brief covers eight findings on `360a268`. The independent V2
extension `28c910d` is merged. No gate source was edited.

## Review fixes

1. Check accent, danger, warning and success text against background,
   surface and surface-muted at 4.5:1. This also covers their non-text use
   at the weaker 3:1 threshold. Existing foreground, muted, border, focus,
   state-pair and selection checks remain. Both Sotai modes pass unchanged.
2. Draw faded graph edges with their edge token at 0.08 alpha and arrow
   fills at 0.6 alpha. The cited fill is an arrowhead, not a content node.
   Read tokens on mode or instance-theme changes, never on each frame.
   Extract force setup into `graphSimulation.ts` to keep concerns separate.
3. Mount the app without waiting for `/api/theme`. Apply the bundled theme
   or a validated browser cache immediately. Failed requests and corrupt
   caches leave the app available. When the response arrives, update tokens,
   logos, translated brand text and app titles. Keep public owner titles.
4. Cache the first OG render, including failure. A failed render serves a
   static, unbranded PNG and does not restart Chromium for each request.
   `/og/og-demo.png` again serves the static demo image.
5. Trim product names. Reject empty names and Unicode control/format
   characters (Cc/Cf), with startup errors that identify the name field.
6. Preserve DOCX library body defaults without a configured font. Apply an
   explicit theme font without forcing a body foreground colour.
7. The coordinator found that the cited author arguments do not reach
   Postgres history. Remove them and their defaults, including forwarding
   arguments in callers. Keep authorization and audit records unchanged.
   Remove other legacy runtime brand literals from assistant messages,
   MCP descriptions, errors and shipped assistant text. Skill IDs, protocol
   headers, paths and user-authored rules remain unchanged. Shipped template
   names are escaped for Markdown and quoted YAML values.
8. Remove both dead translation keys that interpolated a product name into
   the key itself. Check all UI translation bundles for this class of error.

## Failing-first evidence

All new checks were written before their fixes. Focused verification passes
40 checks in ten files. Thirty-nine checks were observed failing first;
the remaining check is the positive control for both Sotai palettes.
Before/after logs are in `artifacts/theme-review/`.

| Finding | Regression file | Before evidence |
|---|---|---|
| 1, 5 | `server/theme/validation.test.ts` | `validation-before.log`: 18 failures |
| 2 | `web/src/app/graph/GraphCanvas.theme.test.tsx` | `graph-before.log`: 3 failures |
| 3 | `web/src/main.theme.test.ts`, `web/src/theme/loading.test.tsx` | `loading-before.log`: 6 failures |
| 4 | `server/theme/og.test.ts` | `og-before.log`: 3 failures |
| 6 | `server/export/docx.theme.test.ts` | `docx-before.log`: 2 failures |
| 7 | `server/theme/brand-source.test.ts`, `server/assistant/brandText.test.ts` | `brand-before.log`, `assistant-text-before.log`: 4 failures |
| 8 | `web/src/i18n/keys.test.ts` | `keys-before.log`: 1 failure |
| Startup order | `server/theme/imports.test.ts` | `imports-before.log`: 2 failures |

The existing assistant and MCP tests then found three obsolete brand
literals. Their failing runs are `brand-runtime-before.log` and
`mcp-brand-before.log`. Only those literals changed, under the coordinator's
standing approval.

The broader brand audit also exposed two startup-order errors introduced by
these fixes. Restore instrumentation as the first server import and defer
theme reads in errors and fallback prompts until runtime. Static output
schemas use neutral descriptions. Their two regressions failed first and
pass after the correction. The final R2 run covers the correction.

## End checks

- `npm run typecheck`: PASS with tsrs.
- Full `npm test -- --maxWorkers 2`: PASS at `67e6c15`, 5,298 passed and two existing skips.
- `npm run gate:theme` with the V2 extension: PASS, all 276 cases at `ea157fe`.
- R2: PASS at `ea157fe`, 5,300 tests passed and two existing tests skipped;
  467 files passed and one existing file skipped. No runtime errors.
- R4: PASS at `ea157fe`, image build and both default/custom deploy smokes.
- R5: PASS at `ea157fe`, no raw UI chrome colours.
- R1 was not rerun, as directed in the review brief.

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
| `server/assistant/publicRoutes.test.ts:248` | `expect(res.json().error).toBe('Folio AI is not configured for this site');` | `expect(res.json().error).toBe('Sotai AI is not configured for this site');` |
| `server/assistant/sharedKeysResolution.test.ts:105` | `expect(run.json().error).toBe('No Folio AI key is configured — add your own key in account settings or ask an administrator');` | `expect(run.json().error).toBe('No Sotai AI key is configured — add your own key in account settings or ask an administrator');` |
| `server/mcpBuilders/create.ts:114` (error expectation at line 122) | `'filled in by Folio'` | `'filled in by Sotai'` |

The coordinator also directed removal of unused actor arguments. Test calls
now use the reduced function arity; assertion methods and expected outcomes
are unchanged. [The call-site ledger](THEME-REVIEW-TESTS.md) lists every
changed test call. No test was deleted, skipped, focused or given a longer
timeout. No existing `publicSeo.test.ts` assertion changed.

## Final receipts and cleanup

| Command | Receipt | Result |
|---|---|---|
| `npm test -- --maxWorkers 2` on private services | `artifacts/theme-review/full-test.log` | Exit 0 at `67e6c15`; 5,298 passed, two existing skips |
| `npm run gate:theme` | `e2e/theme/artifacts/1793018870926-14757/results.json` | Exit 0; 276 PASS |
| `npm run gate:theme -- --regressions --only=R2,R4,R5` | `e2e/theme/artifacts/1793019463239-4109/results.json` | Exit 1; R4 and R5 pass; one R2 timeout |
| `npm run gate:theme -- --regressions --only=R2` | `e2e/theme/artifacts/1793020942988-59716/results.json` | Exit 0; full R2 PASS |

The first R2 run had one timeout in the unchanged
`server/moveRenameKeepsChildren.test.ts:35` case. It exceeded its existing
five-second limit. Its other 5,299 tests passed. All five tests in that file
then passed unchanged in a focused run (`rename-timeout-rerun.log`) and in
the final full R2 rerun. No code, assertion or timeout changed between those
runs. The failed receipt remains available; no root cause is claimed.

All final gate receipts record complete cleanup and absent root test data.
No theme test container, volume, network or tagged image remains. Root
`data/` and `web/dist/` are absent. The temporary source-audit file was removed.
The coordinator-owned checkout, dependency tree and requested evidence remain.
No OrbStack release, port-forward, push, history rewrite or delegation occurred.
