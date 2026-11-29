// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { mountNativeRoot } from './native-runtime.steps';
import { IslandBridge } from '../root/bridge';
import { islandInputs } from '../root/acceptance.steps';
import { shellRoot } from './acceptance.steps';

vi.mock('../root/ReactIsland', () => ({ ReactIsland: () => null }));

test('S3B-09 withdrawing an identity synchronously hides its native breadcrumb text', async () => {
  const wrapper = document.createElement('div'); const container = document.createElement('div'); wrapper.append(container); document.body.append(wrapper);
  const surface = mountNativeRoot(container, shellRoot());

  try {
    const title = await screen.findByRole('button', { name: 'Current work plan' });
    await waitFor(() => expect(wrapper.querySelector('[data-sotai-shell]')?.hasAttribute('hidden')).toBe(false));
    surface.bridge.withdrawIdentity(1);
    expect(title.isConnected && title.closest('[hidden]') === null && getComputedStyle(title).visibility !== 'hidden',
      'the private native breadcrumb must be withdrawn with the identity, before the next model message').toBe(false);
  } finally { surface.dispose(); wrapper.remove(); }
});


test('S3B-20/38/66 the production header keeps its adjacent properties target and keyboard rename focus', async () => {
  const wrapper = document.createElement('div'); const container = document.createElement('div'); wrapper.append(container); document.body.append(wrapper);
  const surface = mountNativeRoot(container, shellRoot());

  try {
    const title = await screen.findByRole('button', { name: 'Current work plan' });
    const properties = title.closest('nav')?.nextElementSibling;
    expect(properties?.hasAttribute('data-header-properties-slot')).toBe(true);
    expect(screen.getByRole('separator').tabIndex).toBe(0);
    fireEvent.click(title);
    const input = await screen.findByRole('textbox'); await waitFor(() => expect(document.activeElement).toBe(input));
    fireEvent.input(input, { target: { value: 'Canceled draft' } }); fireEvent.keyDown(input, { key: 'Escape' });
    await screen.findByRole('button', { name: 'Current work plan' }); expect(screen.queryByRole('textbox')).toBeNull();
    expect(wrapper.querySelector('[data-header-properties-slot]')).toBe(properties);
  } finally { surface.dispose(); wrapper.remove(); }
});

test('S3B-09/102 a delayed native frame mount and publication cannot reveal a withdrawn identity', () => {
  const bridge = new IslandBridge(); const model = shellRoot(); bridge.observe(model); bridge.publish(islandInputs(model));
  const old = document.createElement('div'); const release = bridge.attachShellFrame(old, 1, 2); expect(old.hidden).toBe(false);
  bridge.withdrawIdentity(1); expect(old.hidden).toBe(true);
  const delayed = document.createElement('div'); const releaseDelayed = bridge.attachShellFrame(delayed, 1, 2);
  bridge.publish(islandInputs(model)); expect(old.hidden).toBe(true); expect(delayed.hidden).toBe(true);
  release(); releaseDelayed(); bridge.dispose();
});

test('S3B-22/102 releasing an old frame lease cannot hide the current lease on the same DOM element', () => {
  const bridge = new IslandBridge(); const model = shellRoot(); bridge.observe(model); bridge.publish(islandInputs(model));
  const element = document.createElement('div'); const oldRelease = bridge.attachShellFrame(element, 1, 2);
  const release = bridge.attachShellFrame(element, 1, 2); oldRelease(); expect(element.hidden).toBe(false);
  bridge.withdrawIdentity(1); expect(element.hidden).toBe(true); oldRelease(); expect(element.hidden).toBe(true);
  release(); bridge.dispose();
});

test('S3B-05/22/102 old frame mounts, releases and withdrawal cannot hide or reveal the replacement identity', () => {
  const bridge = new IslandBridge(); const old = shellRoot(); bridge.observe(old); bridge.publish(islandInputs(old));
  const oldElement = document.createElement('div'); const oldRelease = bridge.attachShellFrame(oldElement, 1, 2);
  bridge.withdrawIdentity(1);

  const next = { ...old, revision: old.revision + 10, routeLifetime: 4,
    auth: { ...old.auth, generation: 2 }, session: { branch: 1, reporter: 2, subject: 'next', isAdmin: false },
    shell: { ...old.shell, lifetime: 4 } };

  bridge.observe(next); bridge.publish(islandInputs(next));
  const nextElement = document.createElement('div'); const release = bridge.attachShellFrame(nextElement, 2, 4);
  expect(nextElement.hidden).toBe(false); oldRelease(); bridge.withdrawIdentity(1); bridge.publish(islandInputs(old));
  const late = document.createElement('div'); const lateRelease = bridge.attachShellFrame(late, 1, 2);
  expect(oldElement.hidden).toBe(true); expect(late.hidden).toBe(true); expect(nextElement.hidden).toBe(false);
  lateRelease(); release(); bridge.dispose();
});

for (const slot of ['assistant', 'properties', 'content', 'history'] as const) {
  test(`S3B-22/78 old ${slot} release cannot remove its live replacement or change its stable target on publication`, () => {
    const bridge = new IslandBridge(); const model = shellRoot(); bridge.observe(model); bridge.publish(islandInputs(model));
    const old = document.createElement('div'); const current = document.createElement('div');
    const oldRelease = bridge.attachShellSlot(slot, old, 1, 2, null);
    const release = bridge.attachShellSlot(slot, current, 1, 2, null); oldRelease();
    expect(bridge.getSnapshot().shellTargets[slot]).toBe(current);
    const next = { ...model, revision: model.revision + 1, shell: { ...model.shell, width: 416 } };
    bridge.observe(next); bridge.publish(islandInputs(next)); expect(bridge.getSnapshot().shellTargets[slot]).toBe(current);
    release(); expect(bridge.getSnapshot().shellTargets[slot]).toBeNull(); bridge.dispose();
  });
}

test('S3B-09/102 a native frame stays hidden until its matching authenticated inputs publish', () => {
  const bridge = new IslandBridge(); const model = shellRoot(); bridge.observe(model);
  const frame = document.createElement('div'); const release = bridge.attachShellFrame(frame, 1, 2); expect(frame.hidden).toBe(true);
  bridge.publish(islandInputs(model)); expect(frame.hidden).toBe(false);
  bridge.withdrawIdentity(1); bridge.publish(islandInputs(model)); expect(frame.hidden).toBe(true);
  release(); bridge.dispose();
});
