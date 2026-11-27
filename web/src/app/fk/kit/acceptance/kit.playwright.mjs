// Browser acceptance for the Foldkit kit: the items of docs/foldkit/kit-failures.md that need real focus, paint order,
// scrolling, hit testing or a native control. The scene tests (../kit.scene.test.ts, trash/page/kit.scene.test.ts) own the rest.
//
//   node web/src/app/fk/kit/acceptance/kit.playwright.mjs <base url> <output dir>
//   base url: http://localhost:5199 with Vite running `npx vite --config web/vite.config.ts --port 5199 --strictPort`
//   (it serves web/kit-acceptance.html and web/kit-proof-trash.html).
//
// Writes <output dir>/report.json and one screenshot per failed check. Exit code 1 when a check fails.
import { start } from './runner.mjs';
import { run as buttonAndSelect } from './button-select.mjs';
import { run as modal } from './modal.mjs';
import { run as menuAndTabs } from './menu-tabs.mjs';
import { run as commandPalette } from './command.mjs';
import { run as trashPurge } from './trash-purge.mjs';
import { run as switcherKeys } from './switcher-keys.mjs';
import { run as switcherSearch } from './switcher-search.mjs';
import { run as switcherSaved } from './switcher-saved.mjs';
import { run as switcherActions } from './switcher-actions.mjs';

const [baseUrl, out] = process.argv.slice(2);

if (!baseUrl || !out) { console.error('usage: kit.playwright.mjs <base url> <output dir>'); process.exit(2); }

const { check, finish } = await start(baseUrl, out);

await buttonAndSelect(check);

await modal(check);

await menuAndTabs(check);

await commandPalette(check);

await trashPurge(check);

if (process.env.KIT_SKIP_SWITCHER !== '1') { await switcherKeys(check); await switcherSearch(check); await switcherSaved(check); await switcherActions(check); }

await finish();
