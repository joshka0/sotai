// Bridge/DOM diagnostics for the native frame fix. The full root and browser gate remain separate.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';

const repo = new URL('../../../../', import.meta.url);

const sources = JSON.parse(await readFile(new URL('./product-sources.json', import.meta.url), 'utf8'));

for (const [name, expected] of Object.entries({ ...sources.sha256, ...sources.installed_dependency_sha256 })) {
  const actual = createHash('sha256').update(await readFile(new URL(name, repo))).digest('hex');
  assert.equal(actual, expected, `Source differs from ${sources.product_commit}: ${name}; review before replay`);
}

const preflight = await readFile(new URL('node_modules/tailwindcss/preflight.css', repo), 'utf8');

const hiddenRule = preflight.match(/\[hidden\]:where\(:not\(\[hidden='until-found'\]\)\)\s*\{[^}]+\}/)?.[0];

assert.ok(hiddenRule?.includes('display: none !important;'), 'Installed hidden rule must override the flex utility');

const dom = new JSDOM('<!doctype html><html><head></head><body><div data-sotai-application></div></body></html>', {
  url: 'https://sotai.example/s/demo/p/page-1', pretendToBeVisual: true,
});

for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent']) {
  Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
}

const style = document.createElement('style');

style.textContent = `.flex { display: flex; }\n${hiddenRule}`;

document.head.append(style);

const { IslandBridge } = await import('../../../../web/src/app/fk/root/bridge.ts');

const { installSession, retireSession, isCurrentSession } = await import('../../../../web/src/app/fk/session/unauthorized.ts');

const { propsModule } = await import('../../../../node_modules/foldkit/dist/propsModule.js');

const checks = [];

const check = (name, condition) => { assert.ok(condition, name); checks.push(name); };

const inputsFor = (generation) => ({
  revision: generation, branch: 1, routeLifetime: generation,
  location: { pathname: '/s/demo/p/page-1', search: '', hash: '' },
  route: { _tag: 'Page', space: 'demo', pageId: 'page-1' },
  auth: { generation, phase: { _tag: 'Authenticated' } },
  shell: { lifetime: generation },
});

const makeFrame = () => {
  const element = document.createElement('div');
  element.dataset.sotaiShell = '';
  element.className = 'flex';
  element.hidden = true; // The shipped view sets h.Hidden(true) before NativeShellFrame mounts.
  element.innerHTML = '<header><nav>Private page title</nav><button title="Editor Alpha, Editor Beta">2</button></header><main><div data-content></div></main>';
  document.querySelector('[data-sotai-application]').append(element);

  return element;
};

const hidden = element => element.hidden && dom.window.getComputedStyle(element).display === 'none';

const patchHidden = element => propsModule.update(
  { data: { props: { hidden: true } }, elm: element },
  { data: { props: { hidden: true } }, elm: element },
);

const bridge = new IslandBridge();

const first = inputsFor(1);

const firstStamp = { instance: 'stage3b-fix-diagnostic', generation: 1 };

bridge.observe(first);

const uninstallFirst = installSession(firstStamp, () => bridge.withdrawIdentity(1));

const frame = makeFrame();

check('native frame starts hidden before its mount', hidden(frame));

// This is the ownership call made by the shipped NativeShellFrame Mount.
const releaseFirstFrame = bridge.attachShellFrame(frame, 1, 1);

check('registration waits for a matching publication', hidden(frame));

bridge.publish(first);

check('current published frame becomes visible', !frame.hidden && dom.window.getComputedStyle(frame).display === 'flex');

patchHidden(frame);

check('an unchanged virtual hidden prop preserves the active frame', !frame.hidden);

const content = frame.querySelector('[data-content]');

const releaseFirstSlot = bridge.attachShellSlot('content', content, 1, 1, null);

check('original content slot is admitted', bridge.getSnapshot().shellTargets.content === content && isCurrentSession(firstStamp));

const retired = retireSession(firstStamp);

const originalObservation = {
  retirement_accepted: retired,
  original_session_current: isCurrentSession(firstStamp),
  react_slot_targets_cleared: Object.values(bridge.getSnapshot().shellTargets).every(value => value === null),
  native_header_connected: frame.querySelector('header').isConnected,
  native_header_hidden_or_inert: !!frame.querySelector('header').closest('[hidden], [inert], [aria-hidden="true"]'),
  native_title_retained: frame.textContent.includes('Private page title'),
  presence_names_retained: frame.querySelector('button').title === 'Editor Alpha, Editor Beta',
};

// The F01 failure predicate is unchanged from the original diagnostic.
const counterexample = originalObservation.retirement_accepted && !originalObservation.original_session_current &&
  originalObservation.react_slot_targets_cleared && originalObservation.native_header_connected &&
  !originalObservation.native_header_hidden_or_inert && originalObservation.native_title_retained;

check('F01 output is withdrawn synchronously', retired && !counterexample && hidden(frame));

patchHidden(frame);

bridge.publish(first);

check('late old publication or prop patch cannot reveal the retired frame', hidden(frame));

const delayed = makeFrame();

const releaseDelayed = bridge.attachShellFrame(delayed, 1, 1);

check('late old frame mount stays hidden', hidden(delayed));

uninstallFirst();

// These steps begin after the modelled release barrier; this fixture does not exercise admission itself.
const second = inputsFor(2);

const secondStamp = { instance: 'stage3b-fix-diagnostic', generation: 2 };

bridge.observe(second);

const uninstallSecond = installSession(secondStamp, () => bridge.withdrawIdentity(2));

const replacement = makeFrame();

const releaseEarlierLease = bridge.attachShellFrame(replacement, 2, 2);

check('successor frame waits for its own publication', hidden(replacement));

bridge.publish(second);

check('successor publication reveals only its own frame', !replacement.hidden && hidden(frame) && hidden(delayed));

const releaseCurrentLease = bridge.attachShellFrame(replacement, 2, 2);

releaseEarlierLease();

releaseFirstFrame();

releaseFirstSlot();

releaseDelayed();

check('old finalizers preserve the replacement lease', !replacement.hidden);

const rejectOldOnReusedElement = bridge.attachShellFrame(replacement, 1, 1);

rejectOldOnReusedElement();

bridge.withdrawIdentity(1);

bridge.publish(first);

check('stale mount, withdrawal, and publication do not hide the active successor', !replacement.hidden && bridge.isSessionCurrent(2, 'Authenticated'));

check('successor retirement hides its frame', retireSession(secondStamp) && hidden(replacement));

bridge.withdrawIdentity(1);

const rejectRetired = bridge.attachShellFrame(replacement, 2, 2);

bridge.publish(second);

check('stale withdrawal cannot clear the successor retirement fence', bridge.getSnapshot().retiredGeneration === 2 && hidden(replacement));

rejectRetired();

releaseCurrentLease();

uninstallSecond();

bridge.dispose();

const disposalBridge = new IslandBridge();

disposalBridge.observe(first);

disposalBridge.publish(first);

const disposalFrame = makeFrame();

const disposalRelease = disposalBridge.attachShellFrame(disposalFrame, 1, 1);

check('disposal scenario starts with a visible frame', !disposalFrame.hidden);

disposalBridge.dispose();

check('root disposal hides the owned native frame', hidden(disposalFrame));

disposalRelease();

console.log(JSON.stringify({
  diagnostic: 'stage3b-fixed-native-withdrawal', product_commit: sources.product_commit,
  scope: 'real bridge/session/DOM-props methods and installed hidden CSS on a fixture; no full root or browser paint',
  original_f01_observation: originalObservation, counterexample, checks_passed: checks.length, checks,
}, null, 2));

dom.window.close();
