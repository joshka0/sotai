// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { IslandBridge } from './bridge';
import { islandInputs, rootAt } from './acceptance.steps';

const bridges: IslandBridge[] = [];

const noShellTargets = { assistant: null, properties: null, content: null, history: null };

const makeBridge = () => {
  const bridge = new IslandBridge();
  bridges.push(bridge);

  return bridge;
};

afterEach(() => {
  for (const bridge of bridges.splice(0)) bridge.dispose();
  document.body.replaceChildren();
  window.history.replaceState(null, '', '/');
});

test('S3A1-25/55 delayed input publication and old release cannot replace the current portal target', () => {
  const bridge = makeBridge();
  const old = document.createElement('div');
  const current = document.createElement('div');
  const releaseOld = bridge.attach(old);
  const releaseCurrent = bridge.attach(current);
  const latest = islandInputs({ ...rootAt('/s/wiki/p/current'), revision: 9, routeLifetime: 5, locale: 'sv' });
  bridge.publish(latest);
  bridge.publish(islandInputs({ ...rootAt('/s/eng/p/old'), revision: 8, routeLifetime: 4 }));
  releaseOld();
  expect(bridge.getSnapshot()).toEqual({ target: current, inputs: latest, shellTargets: noShellTargets, retiredGeneration: null });
  releaseCurrent();
  expect(bridge.getSnapshot()).toEqual({ target: null, inputs: latest, shellTargets: noShellTargets, retiredGeneration: null });
});

test('S3A1-34/55 withdrawal hides an open native dialog and aborts active work before its message is handled', () => {
  window.history.replaceState(null, '', '/trash');
  const bridge = makeBridge();
  const target = document.createElement('div');
  const dialog = document.createElement('dialog');
  dialog.id = 'acceptance-open-dialog';
  dialog.open = true;
  target.append(dialog);
  document.body.append(target);
  bridge.attachNative(target, 2, 1, 1, '/trash');
  const signal = bridge.signal(2, 1, 1, '/trash');
  bridge.withdrawIdentity(1);
  expect(target.hidden).toBe(true);
  expect(dialog.open).toBe(false);
  expect(signal.aborted).toBe(true);
  const late = document.createElement('div');
  bridge.attachNative(late, 3, 1, 1, '/trash');
  expect(late.hidden).toBe(true);
  expect(bridge.signal(3, 1, 1, '/trash').aborted).toBe(true);
});

test('S3A1-55 old native release cannot hide or retire a newer slot', () => {
  window.history.replaceState(null, '', '/trash');
  const bridge = makeBridge();
  const old = document.createElement('div');
  const current = document.createElement('div');
  const releaseOld = bridge.attachNative(old, 2, 1, 1, '/trash');
  bridge.attachNative(current, 4, 1, 2, '/trash');
  const signal = bridge.signal(4, 1, 2, '/trash');
  releaseOld();
  expect(current.hidden).toBe(false);
  expect(signal.aborted).toBe(false);
  const delayed = document.createElement('div');
  bridge.attachNative(delayed, 3, 1, 1, '/trash');
  expect(delayed.hidden).toBe(true);
  expect(current.hidden).toBe(false);
  expect(signal.aborted).toBe(false);
});

test('S3A1-43/56 route preparation and root disposal abort owned scopes and detach observers', () => {
  window.history.replaceState(null, '', '/import/job-a');
  const bridge = makeBridge();
  const signal = bridge.signal(2, 1, 1, '/import/job-a');
  bridge.prepareNavigation('/trash');
  expect(signal.aborted).toBe(true);
  expect(bridge.isCurrent(2)).toBe(false);
  window.history.replaceState(null, '', '/trash');
  const next = bridge.signal(4, 1, 1, '/trash');
  const events: unknown[] = [];
  bridge.bind((event) => events.push(event));
  bridge.dispose();
  expect(next.aborted).toBe(true);
  const count = events.length;
  bridge.send({ _tag: 'TitleChanged', routeLifetime: 4, title: 'Late title' });
  expect(events).toHaveLength(count);
});
