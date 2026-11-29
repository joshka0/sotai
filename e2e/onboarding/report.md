# Onboarding gate run

Source: `0c5aa890842d522733c866947db7642e43a6c852` (0 uncommitted files). Test baseline: `7bdfd40`.

Reproduce: `npm run gate:onboarding`.

Started: 2026-11-02T02:30:15.034Z. Elapsed: 241223 ms. Budget: 1200000 ms.

Results: {"PASS":92,"RED":0,"PREREQUISITE-RED":0,"HARNESS_ERROR":0,"BUDGET":0}. Cleanup complete: true.

Load average samples: start 6/5.6/5.8; built 7.6/5.9/5.9; repository 7.6/5.9/5.9; first run 7.6/5.9/5.9; template 6.3/5.8/5.8; double click 5.9/5.7/5.8; reload during request 5.3/5.6/5.8; import control 5.2/5.6/5.8; import 4.9/5.5/5.7; partial import 4.9/5.5/5.7; refused import 5.3/5.6/5.7; import restart 4.9/5.5/5.7; populated 4.1/5.2/5.6; end 5/5.3/5.6.

Receipt: `artifacts/1793586615033-31028/results.json`. The folder also has gate sources, server logs, HTTP receipts, axe and layout results and screenshots.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| I1 | 3 | 3 | PASS |
| I2 | 3 | 3 | PASS |
| I3 | 2 | 2 | PASS |
| I4 | 2 | 2 | PASS |
| I5 | 2 | 2 | PASS |
| I6 | 2 | 2 | PASS |
| I7 | 1 | 1 | PASS |
| A1 | 1 | 1 | PASS |
| A2 | 1 | 1 | PASS |
| A3 | 1 | 1 | PASS |
| A4 | 1 | 1 | PASS |
| A5 | 2 | 2 | PASS |
| A6 | 2 | 2 | PASS |
| A7 | 5 | 5 | PASS |
| H1 | 3 | 3 | PASS |
| H2 | 3 | 3 | PASS |
| H3 | 3 | 3 | PASS |
| H4 | 3 | 3 | PASS |
| H5 | 3 | 3 | PASS |
| H6 | 2 | 2 | PASS |
| H7 | 2 | 2 | PASS |
| H8 | 1 | 1 | PASS |
| E1 | 1 | 1 | PASS |
| E2 | 2 | 2 | PASS |
| E3 | 4 | 4 | PASS |
| X1 | 1 | 1 | PASS |
| X2 | 3 | 3 | PASS |
| X3 | 20 | 20 | PASS |
| X4 | 10 | 10 | PASS |
| S1 | 2 | 2 | PASS |
| A8 | 1 | 1 | PASS |

| Item | Scenario | Result | Evidence and failure |
|---|---|---|---|
| S1 | repository: no removed wizard keys or "Everything lives in Git" text | PASS | ; S1-removed.json |
| S1 | repository: every onboarding key exists in every locale | PASS | ; S1-missing.json; app bundles: en, uk |
| H8 | repository: tour library is Driver.js 1.10.2 (MIT), no new AGPL/GPL dependency | PASS | ; H8-dependencies.json |
| H1 | first run: first-admin sign-up opens no tour, feature or AI screen | PASS | ; after /: popovers=0, dialogs=0; screens/001-after-signup.png |
| A1 | first run: one start screen with exactly three choices, no steps, features or AI | PASS | ; screens/002-start-screen.png; choices: ["Import from Confluence","Start blank","Use a template"]; Sotai Set up your workspace Import from Confluence Start blank Use a template Continue Sign out |
| X2 | first run: start screen opens with focus on its heading | PASS | ; focus: H1:Set up your workspace |
| X1 | first run: choice group: one tab stop, arrow keys, visible focus | PASS | ; focus style: {"outline":"none 3px","shadow":"rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgb(250, 250, 250) 0px 0px 0px 2px, rgb(29, 78, 216) 0px 0px 0px 4px, oklab(0.204625 0.00000931323 0.00000409782 / 0.27) 0px 1px 2px 0px inset"}; entered=Import from Confluence back=Import from Confluence moved=Start blank checked=true |
| X3 | first run: start screen light desktop | PASS | ; screens/003-start-screen-light-desktop.png; axe-start screen-light-desktop.json |
| X3 | first run: start screen dark desktop | PASS | ; screens/004-start-screen-dark-desktop.png; axe-start screen-dark-desktop.json |
| X3 | first run: start screen light phone | PASS | ; screens/005-start-screen-light-phone.png; axe-start screen-light-phone.json |
| X3 | first run: start screen dark phone | PASS | ; screens/006-start-screen-dark-phone.png; axe-start screen-dark-phone.json |
| X4 | first run: start screen light phone | PASS | ; screens/007-start-screen-light-phone.png; layout-start screen-light.json |
| X4 | first run: start screen dark phone | PASS | ; screens/008-start-screen-dark-phone.png; layout-start screen-dark.json |
| X2 | first run: a choice panel opens with focus on its heading | PASS | ; focus: H1:Start blank |
| A7 | first run: leaving the start screen by back creates nothing | PASS | ; {"spaces":0,"content":0,"slugs":[]} |
| A7 | first run: leaving the start screen by reload creates nothing | PASS | ; {"spaces":0,"content":0,"slugs":[]} |
| A7 | first run: leaving the start screen by sign-out creates nothing | PASS | ; sign-out 200; {"spaces":0,"content":0,"slugs":[]} |
| A3 | first run: start blank creates exactly one space and lands on its home with New page | PASS | ; screens/009-blank-space-home.png; {"spaces":1,"content":2,"slugs":["gate-blank-space"]} |
| A2 | first run: no start screen once the instance has a space | PASS |  |
| A4 | template: use a template shows and creates exactly the starter template | PASS | ; preview: ["Home","How we work","Runbooks","Meeting notes"]; A4-created.json |
| A7 | double click: a double click on Create space makes one space | PASS | ; {"spaces":1,"content":2,"slugs":["gate-double-space"]} |
| A7 | reload during request: a reload while the space is being created leaves one space | PASS | ; {"spaces":1,"content":2,"slugs":["gate-double-space"]} |
| A5 | import control: control: the Confluence fixture imports through the existing job API | PASS | ; A5-control.json |
| A5 | import: import starts the Confluence job and shows the report with counts and links | PASS | ; confluence requests with the token: [redacted] import-1001.json; screens/010-import-report-1001.png; import-1001-shown.json |
| A6 | partial import: a partial import keeps a report and the space links to it | PASS | ; confluence requests with the token: [redacted] import-2001.json; screens/011-import-report-2001.png; import-2001-shown.json; spaces after import: ["gate-partial-root"], target gate-partial-root |
| A6 | refused import: a failed import keeps a report, and any space it made links to it | PASS | ; confluence requests with the token: [redacted] import-3001.json; screens/012-import-report-3001.png; import-3001-shown.json; spaces after import: [], target null |
| A8 | import restart: an import report, its page and the space-home link answer the same after a restart | PASS | ; A8-restart.json |
| I3 | populated: waitA who reads no space lands on the ask-your-admin page | PASS | ; screens/013-no-space-waitA.png; controls: ["Sign out"] |
| I3 | populated: waitB who reads no space lands on the ask-your-admin page | PASS | ; screens/014-no-space-waitB.png; controls: ["Sign out"] |
| X2 | populated: ask-your-admin page opens with focus on its heading | PASS | ; focus: H1:Ask your admin for access |
| X3 | populated: ask-your-admin page light desktop | PASS | ; screens/015-ask-your-admin-page-light-desktop.png; axe-ask-your-admin page-light-desktop.json |
| X3 | populated: ask-your-admin page dark desktop | PASS | ; screens/016-ask-your-admin-page-dark-desktop.png; axe-ask-your-admin page-dark-desktop.json |
| X3 | populated: ask-your-admin page light phone | PASS | ; screens/017-ask-your-admin-page-light-phone.png; axe-ask-your-admin page-light-phone.json |
| X3 | populated: ask-your-admin page dark phone | PASS | ; screens/018-ask-your-admin-page-dark-phone.png; axe-ask-your-admin page-dark-phone.json |
| X4 | populated: ask-your-admin page light phone | PASS | ; screens/019-ask-your-admin-page-light-phone.png; layout-ask-your-admin page-light.json |
| X4 | populated: ask-your-admin page dark phone | PASS | ; screens/020-ask-your-admin-page-dark-phone.png; layout-ask-your-admin page-dark.json |
| I4 | populated: added to a space while waiting: reload lands on that space home | PASS |  |
| I4 | populated: a space made instance-wide while waiting: reload lands on that space home | PASS |  |
| I7 | populated: invite acceptance asks no theme and the account starts on System | PASS | ; theme controls: 0; submit enabled before any theme choice: true; theme after sign-up: {"stored":"\"system\"","attribute":null}; after /s/gate-second-open-space: popovers=0, dialogs=0 |
| H1 | populated: invite acceptance and first visit open no tour | PASS | ; after /s/gate-open-space: popovers=0, dialogs=0 |
| I5 | populated: invited user reads every instance-wide space as a viewer on first load | PASS | ; invited: [["gate-open-space","viewer"],["gate-second-open-space","viewer"]] |
| I1 | populated: invited user opens / and lands on a space home | PASS |  |
| H1 | populated: OIDC first sign-in opens no tour | PASS | ; OIDC callback: 302; token requests: 1; after /s/gate-open-space: popovers=0, dialogs=0 |
| I5 | populated: OIDC user reads every instance-wide space as a viewer on first load | PASS | ; oidc: [["gate-open-space","viewer"],["gate-second-open-space","viewer"]] |
| I1 | populated: OIDC user opens / and lands on a space home | PASS |  |
| I1 | populated: explicit member opens / and lands on a space home | PASS |  |
| I2 | populated: member (not a space creator) sees no create-space control | PASS | ; /: ["Switch space","Star this space","Space menu","New page at the space root","New page","Space home","Gate closed space","Add a page","More actions","Gate doc","Add a page","More actions","Gate empty folder","Gate table","Add a page","More actions","Undo","Ask AI","User menu","Hide sidebar","Gate closed space","Page icon","Gate closed space","Timer","Notifications","History","Export","Star this page","Page access","Share","Search and jump to…","Properties (0)","Comments","Reading","Live edit","Source","Collapse section","Local graph","Open full size","Hide local graph","1 — direct links","2 — t; /welcome: ["Go home"] |
| I2 | populated: oidc (not a space creator) sees no create-space control | PASS | ; /: ["Switch space","Star this space","Space home","Gate open space","Ask AI","User menu","Hide sidebar","Gate open space","Notifications","History","Export","Star this page","Page access","Search and jump to…","Properties (0)","Comments","Collapse section","Local graph","Open full size","Hide local graph","1 — direct links","2 — through one page","3 — through two pages","Hide outline","Gate open space","About this space","Access"]; /welcome: ["Go home"] |
| I2 | populated: waitA (not a space creator) sees no create-space control | PASS | ; /: ["Switch space","Star this space","Space home","Gate closed space","Gate doc","Gate empty folder","Gate table","Ask AI","User menu","Hide sidebar","Gate closed space","Notifications","History","Export","Star this page","Page access","Search and jump to…","Properties (0)","Comments","Collapse section","Local graph","Open full size","Hide local graph","1 — direct links","2 — through one page","3 — through two pages","Hide outline","Gate closed space","About this space","Access","Gate doc just now","Gate table just now"]; /welcome: ["Go home"] |
| I6 | populated: a user deactivated by admin cannot read an instance-wide space | PASS | ; after deactivation: tree 401, spaces 401 {"error":"authentication required"} |
| I6 | populated: a user deactivated by SCIM cannot read an instance-wide space | PASS | ; OIDC callback: 302; after deactivation: tree 401, spaces 401 {"error":"authentication required"} |
| E1 | populated: empty space home: name as heading, no developer words, New page for an editor | PASS | ; Properties (0) Comments Live Reading Live edit Source Gate empty space  Welcome to the Gate empty space space. This is its home page: everyone in the space sees it first. Edit it to say what the space is for.  About this space  Replace this with what the space covers, who looks after it, and where to ask questions.  Local graph Depth 1 2 3 Link pages to each other — they will appear here. Outline Gate empty space About this space New page New folder Access  1 page · Last updated just now  Get st; screens/021-empty-space-editor.png |
| E2 | populated: a viewer sees no create action on an empty space | PASS | ; ["Properties (0)","Comments","Collapse section","Local graph","Open full size","Hide local graph","1 — direct links","2 — through one page","3 — through two pages","Hide outline","Gate empty space","About this space","Access"] |
| E2 | populated: a viewer sees no create action on an empty folder | PASS | ; ["Access"] |
| E3 | populated: empty space says what belongs there | PASS | ; empty state: Pages and folders you add to this space appear here. |
| E3 | populated: empty folder says what belongs there | PASS | ; empty state: Pages and folders in this space appear here. |
| E3 | populated: a search with no result says what belongs there | PASS | ; empty state: No pages match your search. |
| E3 | populated: empty trash says what belongs there | PASS | ; empty state: Deleted pages appear here until you restore or remove them. |
| X3 | populated: empty space home light desktop | PASS | ; screens/022-empty-space-home-light-desktop.png; axe-empty space home-light-desktop.json |
| X3 | populated: empty space home dark desktop | PASS | ; screens/023-empty-space-home-dark-desktop.png; axe-empty space home-dark-desktop.json |
| X3 | populated: empty space home light phone | PASS | ; screens/024-empty-space-home-light-phone.png; axe-empty space home-light-phone.json |
| X3 | populated: empty space home dark phone | PASS | ; screens/025-empty-space-home-dark-phone.png; axe-empty space home-dark-phone.json |
| X4 | populated: empty space home light phone | PASS | ; screens/026-empty-space-home-light-phone.png; layout-empty space home-light.json |
| X4 | populated: empty space home dark phone | PASS | ; screens/027-empty-space-home-dark-phone.png; layout-empty space home-dark.json |
| H2 | populated: first ask-ai opens a one-time hint | PASS | ; screens/028-hint-ask-ai.png |
| H2 | populated: first graph opens a one-time hint | PASS | ; screens/029-hint-graph.png |
| H2 | populated: first table opens a one-time hint | PASS | ; screens/030-hint-table.png |
| H4 | populated: ask-ai hint takes no focus, hides nothing, blocks nothing | PASS | ; {"target":"[data-onboarding-ask]","found":true,"visible":true,"covered":false,"focusInHint":false,"modal":false,"inert":false} |
| H4 | populated: graph hint takes no focus, hides nothing, blocks nothing | PASS | ; {"target":"[data-onboarding-graph] canvas","found":true,"visible":true,"covered":false,"focusInHint":false,"modal":false,"inert":false} |
| H4 | populated: table hint takes no focus, hides nothing, blocks nothing | PASS | ; {"target":"[data-onboarding-table]","found":true,"visible":true,"covered":false,"focusInHint":false,"modal":false,"inert":false} |
| H3 | populated: dismissed ask-ai hint stays dismissed after reload, sign-out and another browser | PASS | ; dismissedHints: ["ask-ai"] |
| H3 | populated: dismissed graph hint stays dismissed after reload, sign-out and another browser | PASS | ; dismissedHints: ["graph"] |
| H3 | populated: dismissed table hint stays dismissed after reload, sign-out and another browser | PASS | ; dismissedHints: ["table"] |
| X3 | populated: open hint light desktop | PASS | ; screens/031-open-hint-light-desktop.png; axe-open hint-light-desktop.json |
| X3 | populated: open hint dark desktop | PASS | ; screens/032-open-hint-dark-desktop.png; axe-open hint-dark-desktop.json |
| X3 | populated: open hint light phone | PASS | ; screens/033-open-hint-light-phone.png; axe-open hint-light-phone.json |
| X3 | populated: open hint dark phone | PASS | ; screens/034-open-hint-dark-phone.png; axe-open hint-dark-phone.json |
| X4 | populated: open hint light phone | PASS | ; screens/035-open-hint-light-phone.png; layout-open hint-light.json |
| X4 | populated: open hint dark phone | PASS | ; screens/036-open-hint-dark-phone.png; layout-open hint-dark.json |
| H5 | populated: the tour starts from the user menu | PASS | ; screens/037-tour-menu.png |
| H5 | populated: the tour starts from Cmd-K | PASS |  |
| H5 | populated: the tour has no other entry point and never starts by itself | PASS | ; /: []; /s/gate-closed-space: []; /s/gate-closed-space/p/01M6D1K3VZ1XXZRJF1ZTSVSAHW: []; /s/gate-empty-space: [] |
| H6 | populated: tour steps are on screen and not covered, at most six, Escape ends it, focus returns (desktop) | PASS | ; H6-steps.json; focus after Escape: User menu |
| H6 | populated: tour steps are on screen and not covered, at most six, Escape ends it, focus returns (phone) | PASS | ; H6-steps.json; focus after Escape: User menu |
| H7 | populated: tour and hints name no API key, provider or model | PASS | ; Your pages Open a page from your space. Find a page Search your spaces or choose an action. Your account Change your settings or sign out. Your pages Open a page from your space. Your account Change your settings or sign out. Ask a question about your pages to find answers with sources.  Dismiss tip Follow a connection to explore related pages.  Dismiss tip Use columns to organize your records and views to explore them.  Dismiss tip |
| X3 | populated: open tour step light desktop | PASS | ; screens/038-open-tour-step-light-desktop.png; axe-open tour step-light-desktop.json |
| X3 | populated: open tour step dark desktop | PASS | ; screens/039-open-tour-step-dark-desktop.png; axe-open tour step-dark-desktop.json |
| X3 | populated: open tour step light phone | PASS | ; screens/040-open-tour-step-light-phone.png; axe-open tour step-light-phone.json |
| X3 | populated: open tour step dark phone | PASS | ; screens/041-open-tour-step-dark-phone.png; axe-open tour step-dark-phone.json |
| X4 | populated: open tour step light phone | PASS | ; screens/042-open-tour-step-light-phone.png; layout-open tour step-light.json |
| X4 | populated: open tour step dark phone | PASS | ; screens/043-open-tour-step-dark-phone.png; layout-open tour step-dark.json |
| H7 | populated: with AI off, no Ask AI control, AI hint or AI tour step | PASS | ; × Your pages Open a page from your space. Previous Next \| × Find a page Search your spaces or choose an action. Previous Next \| × Your account Change your settings or sign out. Previous Done |
