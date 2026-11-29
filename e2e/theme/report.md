# Instance theme gate run

Source: `0c5aa890842d522733c866947db7642e43a6c852`. Test baseline: `8f2ae7490e49935f7ba22907febf6c4f6e5bd1e1`.

Reproduce: `npm run gate:theme`.

Started: 2026-11-02T02:43:38.964Z. Elapsed: 582228 ms. Budget: 1200000 ms.

Results: {"PASS":280,"RED":0,"PREREQUISITE-RED":0,"HARNESS_ERROR":0,"BUDGET":0}. Cleanup complete: true.

Receipt: `artifacts/1793587418963-93462/results.json`. The directory also has gate sources, logs, computed colours, fixture hashes and screenshots.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| T1 | 52 | 52 | PASS |
| T2 | 38 | 38 | PASS |
| T3 | 8 | 8 | PASS |
| T4 | 4 | 4 | PASS |
| T5 | 14 | 14 | PASS |
| V1 | 10 | 10 | PASS |
| V2 | 136 | 136 | PASS |
| V3 | 8 | 8 | PASS |
| C1 | 4 | 4 | PASS |
| C2 | 6 | 6 | PASS |
| R1 | 0 | 0 | NOT RUN |
| R2 | 0 | 0 | NOT RUN |
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |
| R5 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and failure |
|---|---|---|---|
| T1 | neutral light sign-in chrome | PASS | ; before space creation: sign-in screenshot and computed colours |
| T1 | neutral light first-account chrome | PASS | ; before space creation: first-account screenshot and computed colours |
| T1 | neutral light start-screen chrome | PASS | ; before space creation: start-screen screenshot and computed colours |
| T1 | neutral light text chrome | PASS | ; neutral-light-text-colours.json; neutral-light-text.png |
| T1 | neutral light editor chrome | PASS | ; neutral-light-editor-colours.json; neutral-light-editor.png |
| T1 | neutral light menu chrome | PASS | ; neutral-light-menu-colours.json; neutral-light-menu.png |
| T1 | neutral light settings chrome | PASS | ; neutral-light-settings-colours.json; neutral-light-settings.png |
| T1 | neutral light toast chrome | PASS | ; neutral-light-toast-colours.json; neutral-light-toast.png |
| T1 | neutral light table chrome | PASS | ; neutral-light-table-colours.json; neutral-light-table.png |
| T1 | neutral light board chrome | PASS | ; neutral-light-board-colours.json; neutral-light-board.png |
| T1 | neutral light admin chrome | PASS | ; neutral-light-admin-colours.json; neutral-light-admin.png |
| T1 | neutral light public chrome | PASS | ; neutral-light-public-colours.json; neutral-light-public.png |
| T1 | neutral light share chrome | PASS | ; neutral-light-share-colours.json; neutral-light-share.png |
| T2 | neutral light name in browser-title | PASS | ; neutral-light-brand-browser-title.png; browser-title: Theme content sentinel · Sotai |
| T2 | neutral light name in sign-in | PASS | ; sign-in: Sotai Sign in to Sotai  Sign in to continue.  Email Password Sign in  Setting up this Sotai? Create the first account |
| T2 | neutral light name in first-account | PASS | ; first-account: Sotai Create the first account  Only the address set as the first administrator of this Sotai can sign up here. The account becomes an instance admin.  Name Email Password (at least 8 characters) Create and sign in Back to sign in |
| T2 | neutral light name in start-screen | PASS | ; start-screen: Sotai Set up your workspace Import from Confluence Start blank Use a template Continue Sign out |
| T2 | neutral light name in header | PASS | ; neutral-light-brand-header.png; header: Sotai Theme specimens / Theme content sentinel Space members Share Search and jump to… ⌘K |
| T2 | neutral light name in og | PASS | ; neutral-light-brand-og.png; og: website Sotai Sotai — team wiki Markdown pages, data tables, whiteboards and forms for your team, stored as plain files in Git. Self-hosted, open source, with AI agents through MCP. http://127.0.0.1:5198/s/theme-specimens/p/01M6D28VBYPPWNM1MATWXVHG92 http://127.0.0.1:5198/og/default.png 1200 630 Sotai: Team wiki |
| T2 | neutral light name in public | PASS | ; neutral-light-public-identity.json; neutral-light-brand-public.png; public: Theme content sentinel · Theme specimens Theme specimens Theme content sentinel · Theme specimens Theme specimens |
| T2 | neutral light name in share | PASS | ; neutral-light-brand-share.png; share: Sotai / Theme content sentinel Opened via link · View only Theme content sentinel Theme content sentinel  Stored body 742901. Example.  APPROVED  Cell	Choice Yellow cell	Plain Caution  Preserved callout. |
| T3 | neutral light logo and favicon bytes | PASS | ; neutral-light-brand-assets.json |
| T3 | neutral light first-run logo bytes | PASS | ; neutral-light-start-screen-logo.json |
| T4 | neutral light computed and loaded font | PASS | ; neutral-light-font.json |
| T5 | neutral system light, choice light | PASS | ; neutral-light-choice-light-light-colours.json; neutral-light-choice-light-light.png |
| T5 | neutral system light, choice dark | PASS | ; neutral-dark-choice-light-dark-colours.json; neutral-dark-choice-light-dark.png |
| T5 | neutral system light, choice system | PASS | ; neutral-light-choice-light-system-colours.json; neutral-light-choice-light-system.png; neutral-dark-system-live-light-to-dark-colours.json; neutral-dark-system-live-light-to-dark.png |
| C1 | neutral light content palette | PASS | ; neutral-light-content-colours.json |
| T1 | neutral dark sign-in chrome | PASS | ; before space creation: sign-in screenshot and computed colours |
| T1 | neutral dark first-account chrome | PASS | ; before space creation: first-account screenshot and computed colours |
| T1 | neutral dark start-screen chrome | PASS | ; before space creation: start-screen screenshot and computed colours |
| T1 | neutral dark text chrome | PASS | ; neutral-dark-text-colours.json; neutral-dark-text.png |
| T1 | neutral dark editor chrome | PASS | ; neutral-dark-editor-colours.json; neutral-dark-editor.png |
| T1 | neutral dark menu chrome | PASS | ; neutral-dark-menu-colours.json; neutral-dark-menu.png |
| T1 | neutral dark settings chrome | PASS | ; neutral-dark-settings-colours.json; neutral-dark-settings.png |
| T1 | neutral dark toast chrome | PASS | ; neutral-dark-toast-colours.json; neutral-dark-toast.png |
| T1 | neutral dark table chrome | PASS | ; neutral-dark-table-colours.json; neutral-dark-table.png |
| T1 | neutral dark board chrome | PASS | ; neutral-dark-board-colours.json; neutral-dark-board.png |
| T1 | neutral dark admin chrome | PASS | ; neutral-dark-admin-colours.json; neutral-dark-admin.png |
| T1 | neutral dark public chrome | PASS | ; neutral-dark-public-colours.json; neutral-dark-public.png |
| T1 | neutral dark share chrome | PASS | ; neutral-dark-share-colours.json; neutral-dark-share.png |
| T2 | neutral dark name in browser-title | PASS | ; neutral-dark-brand-browser-title.png; browser-title: Theme content sentinel · Sotai |
| T2 | neutral dark name in sign-in | PASS | ; sign-in: Sotai Sign in to Sotai  Sign in to continue.  Email Password Sign in  Setting up this Sotai? Create the first account |
| T2 | neutral dark name in first-account | PASS | ; first-account: Sotai Create the first account  Only the address set as the first administrator of this Sotai can sign up here. The account becomes an instance admin.  Name Email Password (at least 8 characters) Create and sign in Back to sign in |
| T2 | neutral dark name in start-screen | PASS | ; start-screen: Sotai Set up your workspace Import from Confluence Start blank Use a template Continue Sign out |
| T2 | neutral dark name in header | PASS | ; neutral-dark-brand-header.png; header: Sotai Theme specimens / Theme content sentinel Space members Share Search and jump to… ⌘K |
| T2 | neutral dark name in og | PASS | ; neutral-dark-brand-og.png; og: website Sotai Sotai — team wiki Markdown pages, data tables, whiteboards and forms for your team, stored as plain files in Git. Self-hosted, open source, with AI agents through MCP. http://127.0.0.1:5198/s/theme-specimens/p/01M6D28VBYPPWNM1MATWXVHG92 http://127.0.0.1:5198/og/default.png 1200 630 Sotai: Team wiki |
| T2 | neutral dark name in public | PASS | ; neutral-dark-public-identity.json; neutral-dark-brand-public.png; public: Theme content sentinel · Theme specimens Theme specimens Theme content sentinel · Theme specimens Theme specimens |
| T2 | neutral dark name in share | PASS | ; neutral-dark-brand-share.png; share: Sotai / Theme content sentinel Opened via link · View only Theme content sentinel Theme content sentinel  Stored body 742901. Example.  APPROVED  Cell	Choice Yellow cell	Plain Caution  Preserved callout. |
| T3 | neutral dark logo and favicon bytes | PASS | ; neutral-dark-brand-assets.json |
| T3 | neutral dark first-run logo bytes | PASS | ; neutral-dark-start-screen-logo.json |
| T4 | neutral dark computed and loaded font | PASS | ; neutral-dark-font.json |
| T5 | neutral system dark, choice light | PASS | ; neutral-light-choice-dark-light-colours.json; neutral-light-choice-dark-light.png |
| T5 | neutral system dark, choice dark | PASS | ; neutral-dark-choice-dark-dark-colours.json; neutral-dark-choice-dark-dark.png |
| T5 | neutral system dark, choice system | PASS | ; neutral-dark-choice-dark-system-colours.json; neutral-dark-choice-dark-system.png; neutral-light-system-live-dark-to-light-colours.json; neutral-light-system-live-dark-to-light.png |
| C1 | neutral dark content palette | PASS | ; neutral-dark-content-colours.json |
| T5 | neutral table explicit dark follows data-theme without .dark | PASS | ; neutral-explicit-dark-grid.json; neutral-explicit-dark-grid.png; neutral-dark-explicit-dark-grid-palette-colours.json; neutral-dark-explicit-dark-grid-palette.png |
| T2 | neutral name in pdf export | PASS | ; neutral-pdf-brand.json |
| T2 | neutral name in docx export | PASS | ; neutral-docx-brand.json |
| T2 | neutral name in real MCP initialize instructions | PASS | ; neutral-mcp-instructions.json |
| C2 | neutral text, table, board, attachment and markdown export unchanged | PASS | ; neutral-content.json |
| C2 | neutral pdf export content unchanged | PASS | ; neutral-pdf-content.json |
| C2 | neutral docx export content unchanged | PASS | ; neutral-docx-content.json |
| V1 | neutral missing-token | PASS | ; neutral-missing-token-validation.json |
| V1 | neutral bad-colour | PASS | ; neutral-bad-colour-validation.json |
| V1 | neutral missing-logo | PASS | ; neutral-missing-logo-validation.json |
| V1 | neutral unknown-key | PASS | ; neutral-unknown-key-validation.json |
| V1 | neutral unknown-nested-key | PASS | ; neutral-unknown-nested-key-validation.json |
| V2 | neutral light foreground/background minimum 4.5 | PASS | ; neutral-contrast-light-foreground-background-validation.json |
| V2 | neutral light muted/background minimum 4.5 | PASS | ; neutral-contrast-light-muted-background-validation.json |
| V2 | neutral light border/background minimum 3 | PASS | ; neutral-contrast-light-border-background-validation.json |
| V2 | neutral light focus/background minimum 3 | PASS | ; neutral-contrast-light-focus-background-validation.json |
| V2 | neutral light foreground/surface minimum 4.5 | PASS | ; neutral-contrast-light-foreground-surface-validation.json |
| V2 | neutral light muted/surface minimum 4.5 | PASS | ; neutral-contrast-light-muted-surface-validation.json |
| V2 | neutral light border/surface minimum 3 | PASS | ; neutral-contrast-light-border-surface-validation.json |
| V2 | neutral light focus/surface minimum 3 | PASS | ; neutral-contrast-light-focus-surface-validation.json |
| V2 | neutral light foreground/surface-muted minimum 4.5 | PASS | ; neutral-contrast-light-foreground-surface-muted-validation.json |
| V2 | neutral light muted/surface-muted minimum 4.5 | PASS | ; neutral-contrast-light-muted-surface-muted-validation.json |
| V2 | neutral light border/surface-muted minimum 3 | PASS | ; neutral-contrast-light-border-surface-muted-validation.json |
| V2 | neutral light focus/surface-muted minimum 3 | PASS | ; neutral-contrast-light-focus-surface-muted-validation.json |
| V2 | neutral light accent/background minimum 4.5 | PASS | ; neutral-contrast-light-accent-background-validation.json |
| V2 | neutral light accent/surface minimum 4.5 | PASS | ; neutral-contrast-light-accent-surface-validation.json |
| V2 | neutral light accent/surface-muted minimum 4.5 | PASS | ; neutral-contrast-light-accent-surface-muted-validation.json |
| V2 | neutral light accent-foreground/accent minimum 4.5 | PASS | ; neutral-contrast-light-accent-foreground-accent-validation.json |
| V2 | neutral light accent/accent-muted minimum 4.5 | PASS | ; neutral-contrast-light-accent-accent-muted-validation.json |
| V2 | neutral light danger/background minimum 4.5 | PASS | ; neutral-contrast-light-danger-background-validation.json |
| V2 | neutral light danger/surface minimum 4.5 | PASS | ; neutral-contrast-light-danger-surface-validation.json |
| V2 | neutral light danger/surface-muted minimum 4.5 | PASS | ; neutral-contrast-light-danger-surface-muted-validation.json |
| V2 | neutral light danger-foreground/danger minimum 4.5 | PASS | ; neutral-contrast-light-danger-foreground-danger-validation.json |
| V2 | neutral light danger/danger-muted minimum 4.5 | PASS | ; neutral-contrast-light-danger-danger-muted-validation.json |
| V2 | neutral light warning/background minimum 4.5 | PASS | ; neutral-contrast-light-warning-background-validation.json |
| V2 | neutral light warning/surface minimum 4.5 | PASS | ; neutral-contrast-light-warning-surface-validation.json |
| V2 | neutral light warning/surface-muted minimum 4.5 | PASS | ; neutral-contrast-light-warning-surface-muted-validation.json |
| V2 | neutral light warning-foreground/warning minimum 4.5 | PASS | ; neutral-contrast-light-warning-foreground-warning-validation.json |
| V2 | neutral light warning/warning-muted minimum 4.5 | PASS | ; neutral-contrast-light-warning-warning-muted-validation.json |
| V2 | neutral light success/background minimum 4.5 | PASS | ; neutral-contrast-light-success-background-validation.json |
| V2 | neutral light success/surface minimum 4.5 | PASS | ; neutral-contrast-light-success-surface-validation.json |
| V2 | neutral light success/surface-muted minimum 4.5 | PASS | ; neutral-contrast-light-success-surface-muted-validation.json |
| V2 | neutral light success-foreground/success minimum 4.5 | PASS | ; neutral-contrast-light-success-foreground-success-validation.json |
| V2 | neutral light success/success-muted minimum 4.5 | PASS | ; neutral-contrast-light-success-success-muted-validation.json |
| V2 | neutral light foreground/selection minimum 4.5 | PASS | ; neutral-contrast-light-foreground-selection-validation.json |
| V2 | neutral dark foreground/background minimum 4.5 | PASS | ; neutral-contrast-dark-foreground-background-validation.json |
| V2 | neutral dark muted/background minimum 4.5 | PASS | ; neutral-contrast-dark-muted-background-validation.json |
| V2 | neutral dark border/background minimum 3 | PASS | ; neutral-contrast-dark-border-background-validation.json |
| V2 | neutral dark focus/background minimum 3 | PASS | ; neutral-contrast-dark-focus-background-validation.json |
| V2 | neutral dark foreground/surface minimum 4.5 | PASS | ; neutral-contrast-dark-foreground-surface-validation.json |
| V2 | neutral dark muted/surface minimum 4.5 | PASS | ; neutral-contrast-dark-muted-surface-validation.json |
| V2 | neutral dark border/surface minimum 3 | PASS | ; neutral-contrast-dark-border-surface-validation.json |
| V2 | neutral dark focus/surface minimum 3 | PASS | ; neutral-contrast-dark-focus-surface-validation.json |
| V2 | neutral dark foreground/surface-muted minimum 4.5 | PASS | ; neutral-contrast-dark-foreground-surface-muted-validation.json |
| V2 | neutral dark muted/surface-muted minimum 4.5 | PASS | ; neutral-contrast-dark-muted-surface-muted-validation.json |
| V2 | neutral dark border/surface-muted minimum 3 | PASS | ; neutral-contrast-dark-border-surface-muted-validation.json |
| V2 | neutral dark focus/surface-muted minimum 3 | PASS | ; neutral-contrast-dark-focus-surface-muted-validation.json |
| V2 | neutral dark accent/background minimum 4.5 | PASS | ; neutral-contrast-dark-accent-background-validation.json |
| V2 | neutral dark accent/surface minimum 4.5 | PASS | ; neutral-contrast-dark-accent-surface-validation.json |
| V2 | neutral dark accent/surface-muted minimum 4.5 | PASS | ; neutral-contrast-dark-accent-surface-muted-validation.json |
| V2 | neutral dark accent-foreground/accent minimum 4.5 | PASS | ; neutral-contrast-dark-accent-foreground-accent-validation.json |
| V2 | neutral dark accent/accent-muted minimum 4.5 | PASS | ; neutral-contrast-dark-accent-accent-muted-validation.json |
| V2 | neutral dark danger/background minimum 4.5 | PASS | ; neutral-contrast-dark-danger-background-validation.json |
| V2 | neutral dark danger/surface minimum 4.5 | PASS | ; neutral-contrast-dark-danger-surface-validation.json |
| V2 | neutral dark danger/surface-muted minimum 4.5 | PASS | ; neutral-contrast-dark-danger-surface-muted-validation.json |
| V2 | neutral dark danger-foreground/danger minimum 4.5 | PASS | ; neutral-contrast-dark-danger-foreground-danger-validation.json |
| V2 | neutral dark danger/danger-muted minimum 4.5 | PASS | ; neutral-contrast-dark-danger-danger-muted-validation.json |
| V2 | neutral dark warning/background minimum 4.5 | PASS | ; neutral-contrast-dark-warning-background-validation.json |
| V2 | neutral dark warning/surface minimum 4.5 | PASS | ; neutral-contrast-dark-warning-surface-validation.json |
| V2 | neutral dark warning/surface-muted minimum 4.5 | PASS | ; neutral-contrast-dark-warning-surface-muted-validation.json |
| V2 | neutral dark warning-foreground/warning minimum 4.5 | PASS | ; neutral-contrast-dark-warning-foreground-warning-validation.json |
| V2 | neutral dark warning/warning-muted minimum 4.5 | PASS | ; neutral-contrast-dark-warning-warning-muted-validation.json |
| V2 | neutral dark success/background minimum 4.5 | PASS | ; neutral-contrast-dark-success-background-validation.json |
| V2 | neutral dark success/surface minimum 4.5 | PASS | ; neutral-contrast-dark-success-surface-validation.json |
| V2 | neutral dark success/surface-muted minimum 4.5 | PASS | ; neutral-contrast-dark-success-surface-muted-validation.json |
| V2 | neutral dark success-foreground/success minimum 4.5 | PASS | ; neutral-contrast-dark-success-foreground-success-validation.json |
| V2 | neutral dark success/success-muted minimum 4.5 | PASS | ; neutral-contrast-dark-success-success-muted-validation.json |
| V2 | neutral dark foreground/selection minimum 4.5 | PASS | ; neutral-contrast-dark-foreground-selection-validation.json |
| V2 | neutral light text just below 4.5:1 is refused | PASS | ; neutral-near-aa-text-validation.json |
| V2 | neutral light border just below 3:1 is refused | PASS | ; neutral-near-aa-border-validation.json |
| V3 | neutral name cannot execute script or markup | PASS | ; unsafe theme rejected before listen |
| V3 | neutral token cannot execute script or markup | PASS | ; unsafe theme rejected before listen |
| V3 | neutral logo cannot execute script or markup | PASS | ; unsafe theme rejected before listen |
| V3 | neutral replacement patterns in a plain-text name stay literal in app and share page heads | PASS | ; neutral-literal-replacement-heads.json |
| T1 | brand light sign-in chrome | PASS | ; before space creation: sign-in screenshot and computed colours |
| T1 | brand light first-account chrome | PASS | ; before space creation: first-account screenshot and computed colours |
| T1 | brand light start-screen chrome | PASS | ; before space creation: start-screen screenshot and computed colours |
| T1 | brand light text chrome | PASS | ; brand-light-text-colours.json; brand-light-text.png |
| T1 | brand light editor chrome | PASS | ; brand-light-editor-colours.json; brand-light-editor.png |
| T1 | brand light menu chrome | PASS | ; brand-light-menu-colours.json; brand-light-menu.png |
| T1 | brand light settings chrome | PASS | ; brand-light-settings-colours.json; brand-light-settings.png |
| T1 | brand light toast chrome | PASS | ; brand-light-toast-colours.json; brand-light-toast.png |
| T1 | brand light table chrome | PASS | ; brand-light-table-colours.json; brand-light-table.png |
| T1 | brand light board chrome | PASS | ; brand-light-board-colours.json; brand-light-board.png |
| T1 | brand light admin chrome | PASS | ; brand-light-admin-colours.json; brand-light-admin.png |
| T1 | brand light public chrome | PASS | ; brand-light-public-colours.json; brand-light-public.png |
| T1 | brand light share chrome | PASS | ; brand-light-share-colours.json; brand-light-share.png |
| T2 | brand light name in browser-title | PASS | ; brand-light-brand-browser-title.png; browser-title: Theme content sentinel · Test Atlas |
| T2 | brand light name in sign-in | PASS | ; sign-in: Test Atlas Sign in to Test Atlas  Sign in to continue.  Email Password Sign in  Setting up this Test Atlas? Create the first account |
| T2 | brand light name in first-account | PASS | ; first-account: Test Atlas Create the first account  Only the address set as the first administrator of this Test Atlas can sign up here. The account becomes an instance admin.  Name Email Password (at least 8 characters) Create and sign in Back to sign in |
| T2 | brand light name in start-screen | PASS | ; start-screen: Test Atlas Set up your workspace Import from Confluence Start blank Use a template Continue Sign out |
| T2 | brand light name in header | PASS | ; brand-light-brand-header.png; header: Test Atlas Theme specimens / Theme content sentinel Space members Share Search and jump to… ⌘K |
| T2 | brand light name in og | PASS | ; brand-light-brand-og.png; og: website Test Atlas Test Atlas — team wiki Markdown pages, data tables, whiteboards and forms for your team, stored as plain files in Git. Self-hosted, open source, with AI agents through MCP. http://127.0.0.1:5198/s/theme-specimens/p/01M6D2HQPQ4ASSHATBYC3W7EBY http://127.0.0.1:5198/og/default.png 1200 630 Test Atlas: Team wiki |
| T2 | brand light name in public | PASS | ; brand-light-public-identity.json; brand-light-brand-public.png; public: Theme content sentinel · Theme specimens Theme specimens Theme content sentinel · Theme specimens Theme specimens |
| T2 | brand light name in share | PASS | ; brand-light-brand-share.png; share: Test Atlas / Theme content sentinel Opened via link · View only Theme content sentinel Theme content sentinel  Stored body 742901. Example.  APPROVED  Cell	Choice Yellow cell	Plain Caution  Preserved callout. |
| T3 | brand light logo and favicon bytes | PASS | ; brand-light-brand-assets.json |
| T3 | brand light first-run logo bytes | PASS | ; brand-light-start-screen-logo.json |
| T4 | brand light computed and loaded font | PASS | ; brand-light-font.json |
| T5 | brand system light, choice light | PASS | ; brand-light-choice-light-light-colours.json; brand-light-choice-light-light.png |
| T5 | brand system light, choice dark | PASS | ; brand-dark-choice-light-dark-colours.json; brand-dark-choice-light-dark.png |
| T5 | brand system light, choice system | PASS | ; brand-light-choice-light-system-colours.json; brand-light-choice-light-system.png; brand-dark-system-live-light-to-dark-colours.json; brand-dark-system-live-light-to-dark.png |
| C1 | brand light content palette | PASS | ; brand-light-content-colours.json |
| T1 | brand dark sign-in chrome | PASS | ; before space creation: sign-in screenshot and computed colours |
| T1 | brand dark first-account chrome | PASS | ; before space creation: first-account screenshot and computed colours |
| T1 | brand dark start-screen chrome | PASS | ; before space creation: start-screen screenshot and computed colours |
| T1 | brand dark text chrome | PASS | ; brand-dark-text-colours.json; brand-dark-text.png |
| T1 | brand dark editor chrome | PASS | ; brand-dark-editor-colours.json; brand-dark-editor.png |
| T1 | brand dark menu chrome | PASS | ; brand-dark-menu-colours.json; brand-dark-menu.png |
| T1 | brand dark settings chrome | PASS | ; brand-dark-settings-colours.json; brand-dark-settings.png |
| T1 | brand dark toast chrome | PASS | ; brand-dark-toast-colours.json; brand-dark-toast.png |
| T1 | brand dark table chrome | PASS | ; brand-dark-table-colours.json; brand-dark-table.png |
| T1 | brand dark board chrome | PASS | ; brand-dark-board-colours.json; brand-dark-board.png |
| T1 | brand dark admin chrome | PASS | ; brand-dark-admin-colours.json; brand-dark-admin.png |
| T1 | brand dark public chrome | PASS | ; brand-dark-public-colours.json; brand-dark-public.png |
| T1 | brand dark share chrome | PASS | ; brand-dark-share-colours.json; brand-dark-share.png |
| T2 | brand dark name in browser-title | PASS | ; brand-dark-brand-browser-title.png; browser-title: Theme content sentinel · Test Atlas |
| T2 | brand dark name in sign-in | PASS | ; sign-in: Test Atlas Sign in to Test Atlas  Sign in to continue.  Email Password Sign in  Setting up this Test Atlas? Create the first account |
| T2 | brand dark name in first-account | PASS | ; first-account: Test Atlas Create the first account  Only the address set as the first administrator of this Test Atlas can sign up here. The account becomes an instance admin.  Name Email Password (at least 8 characters) Create and sign in Back to sign in |
| T2 | brand dark name in start-screen | PASS | ; start-screen: Test Atlas Set up your workspace Import from Confluence Start blank Use a template Continue Sign out |
| T2 | brand dark name in header | PASS | ; brand-dark-brand-header.png; header: Test Atlas Theme specimens / Theme content sentinel Space members Share Search and jump to… ⌘K |
| T2 | brand dark name in og | PASS | ; brand-dark-brand-og.png; og: website Test Atlas Test Atlas — team wiki Markdown pages, data tables, whiteboards and forms for your team, stored as plain files in Git. Self-hosted, open source, with AI agents through MCP. http://127.0.0.1:5198/s/theme-specimens/p/01M6D2HQPQ4ASSHATBYC3W7EBY http://127.0.0.1:5198/og/default.png 1200 630 Test Atlas: Team wiki |
| T2 | brand dark name in public | PASS | ; brand-dark-public-identity.json; brand-dark-brand-public.png; public: Theme content sentinel · Theme specimens Theme specimens Theme content sentinel · Theme specimens Theme specimens |
| T2 | brand dark name in share | PASS | ; brand-dark-brand-share.png; share: Test Atlas / Theme content sentinel Opened via link · View only Theme content sentinel Theme content sentinel  Stored body 742901. Example.  APPROVED  Cell	Choice Yellow cell	Plain Caution  Preserved callout. |
| T3 | brand dark logo and favicon bytes | PASS | ; brand-dark-brand-assets.json |
| T3 | brand dark first-run logo bytes | PASS | ; brand-dark-start-screen-logo.json |
| T4 | brand dark computed and loaded font | PASS | ; brand-dark-font.json |
| T5 | brand system dark, choice light | PASS | ; brand-light-choice-dark-light-colours.json; brand-light-choice-dark-light.png |
| T5 | brand system dark, choice dark | PASS | ; brand-dark-choice-dark-dark-colours.json; brand-dark-choice-dark-dark.png |
| T5 | brand system dark, choice system | PASS | ; brand-dark-choice-dark-system-colours.json; brand-dark-choice-dark-system.png; brand-light-system-live-dark-to-light-colours.json; brand-light-system-live-dark-to-light.png |
| C1 | brand dark content palette | PASS | ; brand-dark-content-colours.json |
| T5 | brand table explicit dark follows data-theme without .dark | PASS | ; brand-explicit-dark-grid.json; brand-explicit-dark-grid.png; brand-dark-explicit-dark-grid-palette-colours.json; brand-dark-explicit-dark-grid-palette.png |
| T2 | brand name in pdf export | PASS | ; brand-pdf-brand.json |
| T2 | brand name in docx export | PASS | ; brand-docx-brand.json |
| T2 | brand name in real MCP initialize instructions | PASS | ; brand-mcp-instructions.json |
| C2 | brand text, table, board, attachment and markdown export unchanged | PASS | ; brand-content.json |
| C2 | brand pdf export content unchanged | PASS | ; brand-pdf-content.json |
| C2 | brand docx export content unchanged | PASS | ; brand-docx-content.json |
| V1 | brand missing-token | PASS | ; brand-missing-token-validation.json |
| V1 | brand bad-colour | PASS | ; brand-bad-colour-validation.json |
| V1 | brand missing-logo | PASS | ; brand-missing-logo-validation.json |
| V1 | brand unknown-key | PASS | ; brand-unknown-key-validation.json |
| V1 | brand unknown-nested-key | PASS | ; brand-unknown-nested-key-validation.json |
| V2 | brand light foreground/background minimum 4.5 | PASS | ; brand-contrast-light-foreground-background-validation.json |
| V2 | brand light muted/background minimum 4.5 | PASS | ; brand-contrast-light-muted-background-validation.json |
| V2 | brand light border/background minimum 3 | PASS | ; brand-contrast-light-border-background-validation.json |
| V2 | brand light focus/background minimum 3 | PASS | ; brand-contrast-light-focus-background-validation.json |
| V2 | brand light foreground/surface minimum 4.5 | PASS | ; brand-contrast-light-foreground-surface-validation.json |
| V2 | brand light muted/surface minimum 4.5 | PASS | ; brand-contrast-light-muted-surface-validation.json |
| V2 | brand light border/surface minimum 3 | PASS | ; brand-contrast-light-border-surface-validation.json |
| V2 | brand light focus/surface minimum 3 | PASS | ; brand-contrast-light-focus-surface-validation.json |
| V2 | brand light foreground/surface-muted minimum 4.5 | PASS | ; brand-contrast-light-foreground-surface-muted-validation.json |
| V2 | brand light muted/surface-muted minimum 4.5 | PASS | ; brand-contrast-light-muted-surface-muted-validation.json |
| V2 | brand light border/surface-muted minimum 3 | PASS | ; brand-contrast-light-border-surface-muted-validation.json |
| V2 | brand light focus/surface-muted minimum 3 | PASS | ; brand-contrast-light-focus-surface-muted-validation.json |
| V2 | brand light accent/background minimum 4.5 | PASS | ; brand-contrast-light-accent-background-validation.json |
| V2 | brand light accent/surface minimum 4.5 | PASS | ; brand-contrast-light-accent-surface-validation.json |
| V2 | brand light accent/surface-muted minimum 4.5 | PASS | ; brand-contrast-light-accent-surface-muted-validation.json |
| V2 | brand light accent-foreground/accent minimum 4.5 | PASS | ; brand-contrast-light-accent-foreground-accent-validation.json |
| V2 | brand light accent/accent-muted minimum 4.5 | PASS | ; brand-contrast-light-accent-accent-muted-validation.json |
| V2 | brand light danger/background minimum 4.5 | PASS | ; brand-contrast-light-danger-background-validation.json |
| V2 | brand light danger/surface minimum 4.5 | PASS | ; brand-contrast-light-danger-surface-validation.json |
| V2 | brand light danger/surface-muted minimum 4.5 | PASS | ; brand-contrast-light-danger-surface-muted-validation.json |
| V2 | brand light danger-foreground/danger minimum 4.5 | PASS | ; brand-contrast-light-danger-foreground-danger-validation.json |
| V2 | brand light danger/danger-muted minimum 4.5 | PASS | ; brand-contrast-light-danger-danger-muted-validation.json |
| V2 | brand light warning/background minimum 4.5 | PASS | ; brand-contrast-light-warning-background-validation.json |
| V2 | brand light warning/surface minimum 4.5 | PASS | ; brand-contrast-light-warning-surface-validation.json |
| V2 | brand light warning/surface-muted minimum 4.5 | PASS | ; brand-contrast-light-warning-surface-muted-validation.json |
| V2 | brand light warning-foreground/warning minimum 4.5 | PASS | ; brand-contrast-light-warning-foreground-warning-validation.json |
| V2 | brand light warning/warning-muted minimum 4.5 | PASS | ; brand-contrast-light-warning-warning-muted-validation.json |
| V2 | brand light success/background minimum 4.5 | PASS | ; brand-contrast-light-success-background-validation.json |
| V2 | brand light success/surface minimum 4.5 | PASS | ; brand-contrast-light-success-surface-validation.json |
| V2 | brand light success/surface-muted minimum 4.5 | PASS | ; brand-contrast-light-success-surface-muted-validation.json |
| V2 | brand light success-foreground/success minimum 4.5 | PASS | ; brand-contrast-light-success-foreground-success-validation.json |
| V2 | brand light success/success-muted minimum 4.5 | PASS | ; brand-contrast-light-success-success-muted-validation.json |
| V2 | brand light foreground/selection minimum 4.5 | PASS | ; brand-contrast-light-foreground-selection-validation.json |
| V2 | brand dark foreground/background minimum 4.5 | PASS | ; brand-contrast-dark-foreground-background-validation.json |
| V2 | brand dark muted/background minimum 4.5 | PASS | ; brand-contrast-dark-muted-background-validation.json |
| V2 | brand dark border/background minimum 3 | PASS | ; brand-contrast-dark-border-background-validation.json |
| V2 | brand dark focus/background minimum 3 | PASS | ; brand-contrast-dark-focus-background-validation.json |
| V2 | brand dark foreground/surface minimum 4.5 | PASS | ; brand-contrast-dark-foreground-surface-validation.json |
| V2 | brand dark muted/surface minimum 4.5 | PASS | ; brand-contrast-dark-muted-surface-validation.json |
| V2 | brand dark border/surface minimum 3 | PASS | ; brand-contrast-dark-border-surface-validation.json |
| V2 | brand dark focus/surface minimum 3 | PASS | ; brand-contrast-dark-focus-surface-validation.json |
| V2 | brand dark foreground/surface-muted minimum 4.5 | PASS | ; brand-contrast-dark-foreground-surface-muted-validation.json |
| V2 | brand dark muted/surface-muted minimum 4.5 | PASS | ; brand-contrast-dark-muted-surface-muted-validation.json |
| V2 | brand dark border/surface-muted minimum 3 | PASS | ; brand-contrast-dark-border-surface-muted-validation.json |
| V2 | brand dark focus/surface-muted minimum 3 | PASS | ; brand-contrast-dark-focus-surface-muted-validation.json |
| V2 | brand dark accent/background minimum 4.5 | PASS | ; brand-contrast-dark-accent-background-validation.json |
| V2 | brand dark accent/surface minimum 4.5 | PASS | ; brand-contrast-dark-accent-surface-validation.json |
| V2 | brand dark accent/surface-muted minimum 4.5 | PASS | ; brand-contrast-dark-accent-surface-muted-validation.json |
| V2 | brand dark accent-foreground/accent minimum 4.5 | PASS | ; brand-contrast-dark-accent-foreground-accent-validation.json |
| V2 | brand dark accent/accent-muted minimum 4.5 | PASS | ; brand-contrast-dark-accent-accent-muted-validation.json |
| V2 | brand dark danger/background minimum 4.5 | PASS | ; brand-contrast-dark-danger-background-validation.json |
| V2 | brand dark danger/surface minimum 4.5 | PASS | ; brand-contrast-dark-danger-surface-validation.json |
| V2 | brand dark danger/surface-muted minimum 4.5 | PASS | ; brand-contrast-dark-danger-surface-muted-validation.json |
| V2 | brand dark danger-foreground/danger minimum 4.5 | PASS | ; brand-contrast-dark-danger-foreground-danger-validation.json |
| V2 | brand dark danger/danger-muted minimum 4.5 | PASS | ; brand-contrast-dark-danger-danger-muted-validation.json |
| V2 | brand dark warning/background minimum 4.5 | PASS | ; brand-contrast-dark-warning-background-validation.json |
| V2 | brand dark warning/surface minimum 4.5 | PASS | ; brand-contrast-dark-warning-surface-validation.json |
| V2 | brand dark warning/surface-muted minimum 4.5 | PASS | ; brand-contrast-dark-warning-surface-muted-validation.json |
| V2 | brand dark warning-foreground/warning minimum 4.5 | PASS | ; brand-contrast-dark-warning-foreground-warning-validation.json |
| V2 | brand dark warning/warning-muted minimum 4.5 | PASS | ; brand-contrast-dark-warning-warning-muted-validation.json |
| V2 | brand dark success/background minimum 4.5 | PASS | ; brand-contrast-dark-success-background-validation.json |
| V2 | brand dark success/surface minimum 4.5 | PASS | ; brand-contrast-dark-success-surface-validation.json |
| V2 | brand dark success/surface-muted minimum 4.5 | PASS | ; brand-contrast-dark-success-surface-muted-validation.json |
| V2 | brand dark success-foreground/success minimum 4.5 | PASS | ; brand-contrast-dark-success-foreground-success-validation.json |
| V2 | brand dark success/success-muted minimum 4.5 | PASS | ; brand-contrast-dark-success-success-muted-validation.json |
| V2 | brand dark foreground/selection minimum 4.5 | PASS | ; brand-contrast-dark-foreground-selection-validation.json |
| V2 | brand light text just below 4.5:1 is refused | PASS | ; brand-near-aa-text-validation.json |
| V2 | brand light border just below 3:1 is refused | PASS | ; brand-near-aa-border-validation.json |
| V3 | brand name cannot execute script or markup | PASS | ; unsafe theme rejected before listen |
| V3 | brand token cannot execute script or markup | PASS | ; unsafe theme rejected before listen |
| V3 | brand logo cannot execute script or markup | PASS | ; unsafe theme rejected before listen |
| V3 | brand replacement patterns in a plain-text name stay literal in app and share page heads | PASS | ; brand-literal-replacement-heads.json |
