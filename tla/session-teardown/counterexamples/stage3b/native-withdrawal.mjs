// Diagnostic for the reviewed Stage 3B source, not a full browser acceptance test.
// The DOM fixture has the native frame/header and portal-slot ownership in root/view.tsx.
import { JSDOM } from 'jsdom';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const repo = new URL('../../../../', import.meta.url);

const sources = JSON.parse(await readFile(new URL('./product-sources.json', import.meta.url), 'utf8'));

for (const [name, expected] of Object.entries(sources.sha256)) {
  const actual = createHash('sha256').update(await readFile(new URL(name, repo))).digest('hex');

  if (actual !== expected) throw new Error(`Source differs from ${sources.product_commit}: ${name}; review the diagnostic before replay`);
}

const dom = new JSDOM('<!doctype html><html><body><div data-sotai-application><div data-sotai-shell><header><nav>Private page title</nav><button title="Editor Alpha, Editor Beta">2</button></header><main><div id="content"></div></main></div></div></body></html>', {
  url: 'https://sotai.example/s/demo/p/page-1', pretendToBeVisual: true,
});

for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent']) {
  Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
}

const { IslandBridge } = await import('../../../../web/src/app/fk/root/bridge.ts');

const { installSession, retireSession, isCurrentSession } = await import('../../../../web/src/app/fk/session/unauthorized.ts');

const bridge = new IslandBridge();

const stamp = { instance: 'stage3b-diagnostic', generation: 1 };

bridge.observe({
  revision: 1, branch: 1, routeLifetime: 1,
  location: { pathname: '/s/demo/p/page-1', search: '', hash: '' },
  route: { _tag: 'Page', space: 'demo', pageId: 'page-1' },
  auth: { generation: 1, phase: { _tag: 'Authenticated' } },
  shell: { lifetime: 1 },
});

const uninstall = installSession(stamp, () => bridge.withdrawIdentity(stamp.generation));

const content = document.getElementById('content');

const header = document.querySelector('[data-sotai-shell] header');

const detach = bridge.attachShellSlot('content', content, 1, 1, null);

if (!isCurrentSession(stamp) || bridge.getSnapshot().shellTargets.content !== content) {
  throw new Error('Diagnostic setup did not admit the original shell slot');
}

const retired = retireSession(stamp);

const output = {
  diagnostic: 'stage3b-native-shell-withdrawal',
  scope: 'real bridge and session methods; source-shaped DOM fixture; no Foldkit render queue or browser paint',
  retirement_accepted: retired,
  original_session_current: isCurrentSession(stamp),
  react_slot_targets_cleared: Object.values(bridge.getSnapshot().shellTargets).every(value => value === null),
  native_header_connected: header.isConnected,
  native_header_hidden_or_inert: !!header.closest('[hidden], [inert], [aria-hidden="true"]'),
  native_title_retained: header.textContent.includes('Private page title'),
  presence_names_retained: header.querySelector('button').title === 'Editor Alpha, Editor Beta',
};

const violation = output.retirement_accepted && !output.original_session_current &&
  output.react_slot_targets_cleared && output.native_header_connected &&
  !output.native_header_hidden_or_inert && output.native_title_retained;

console.log(JSON.stringify({ ...output, counterexample: violation }, null, 2));

detach();

bridge.dispose();

uninstall();

dom.window.close();

process.exitCode = violation ? 1 : 0;
