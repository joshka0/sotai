// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { Effect } from 'effect';
import { IslandBridge } from '../root/bridge';
import { RootBridge } from '../root/services';
import { islandInputs } from '../root/acceptance.steps';
import { update } from '../root/update';
import { installSession } from '../session/unauthorized';
import { deferredResponse, jsonResponse } from '../network.steps';
import { RenamePage, ResolveAncestor } from './commands';
import { mountNativeRoot } from './native-runtime.steps';
import { moveTo, shellRoot } from './acceptance.steps';

vi.mock('../root/ReactIsland', () => ({ ReactIsland: () => null }));

afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

function setup() {
  window.history.replaceState(null, '', '/s/eng/p/current');
  const base = shellRoot(); const model = { ...base, shell: { ...base.shell, rename: { editing: false, draft: '', optimistic: 'New title', sequence: 3 } } };
  const bridge = new IslandBridge(); bridge.observe(model); bridge.publish(islandInputs(model));
  const toast = vi.fn(); const invalidatePage = vi.fn(); bridge.registerEffects({ toast, invalidatePage, invalidate: () => {} });
  const uninstall = installSession({ instance: 'shell-commands', generation: 1 }, () => bridge.withdrawIdentity(1));
  const held = deferredResponse(); const fetch = vi.fn(() => held.response); vi.stubGlobal('fetch', fetch);

  return { bridge, model, toast, invalidatePage, held, fetch,
    retire: (kind: 'route' | 'identity') => {
      if (kind === 'identity') bridge.withdrawIdentity(1);
      else { const next = update(model, moveTo('/s/eng/p/next')).model; bridge.prepareNavigation(next.location.pathname); bridge.observe(next); bridge.publish(islandInputs(next)); }
    }, dispose: () => { uninstall(); bridge.dispose(); } };
}

for (const transition of ['route', 'identity'] as const) for (const status of [200, 404, 403]) {
  test(`S3B-05/06/63/64 late ancestor ${status} after ${transition} retirement cannot navigate or notify`, async () => {
    const f = setup();

    try {
      const result = Effect.runPromise(ResolveAncestor({ generation: 1, lifetime: 2, space: 'eng', path: 'guides' }).effect.pipe(Effect.provideService(RootBridge, f.bridge)));
      await waitFor(() => expect(f.fetch).toHaveBeenCalledTimes(1)); f.retire(transition);
      f.held.release(jsonResponse(status === 200 ? { id: 'resolved-parent' } : { error: 'Unavailable ancestor' }, status));
      expect((await result)._tag).toBe('EffectFinished'); expect(f.toast).not.toHaveBeenCalled(); expect(f.invalidatePage).not.toHaveBeenCalled();
    } finally { f.held.release(jsonResponse({}, 403)); f.dispose(); }
  });
}

for (const transition of ['route', 'identity'] as const) for (const status of [200, 403]) {
  test(`S3B-05/68 late rename ${status} after ${transition} retirement cannot settle, invalidate or notify`, async () => {
    const f = setup();

    try {
      const result = Effect.runPromise(RenamePage({ generation: 1, lifetime: 2, sequence: 3, pageId: 'current', space: 'eng', title: 'New title' }).effect.pipe(Effect.provideService(RootBridge, f.bridge)));
      await waitFor(() => expect(f.fetch).toHaveBeenCalledTimes(1)); f.retire(transition);
      f.held.release(jsonResponse(status === 200 ? { id: 'current', title: 'New title' } : { error: 'Rename refused' }, status));
      expect((await result)._tag).toBe('EffectFinished'); expect(f.invalidatePage).not.toHaveBeenCalled(); expect(f.toast).not.toHaveBeenCalled();
    } finally { f.held.release(jsonResponse({}, 403)); f.dispose(); }
  });
}

for (const status of [200, 403]) test(`S3B-67 current rename ${status} settles once and updates only current shared data`, async () => {
  const f = setup();

  try {
    const result = Effect.runPromise(RenamePage({ generation: 1, lifetime: 2, sequence: 3, pageId: 'current', space: 'eng', title: 'New title' }).effect.pipe(Effect.provideService(RootBridge, f.bridge)));
    await waitFor(() => expect(f.fetch).toHaveBeenCalledTimes(1)); f.held.release(jsonResponse({ id: 'current', title: 'New title' }, status));
    const message = await result; expect(message._tag).toBe('Bridge');
    const next = update(f.model, message).model;

    if (status === 200) { expect(f.invalidatePage).toHaveBeenCalledExactlyOnceWith('current', 'eng'); expect(f.toast).not.toHaveBeenCalled(); const wrapper = document.createElement('div'); const container = document.createElement('div'); wrapper.append(container); document.body.append(wrapper);
      const native = mountNativeRoot(container, next);

      try { await screen.findByRole('button', { name: 'New title' }); } finally { native.dispose(); wrapper.remove(); } }
    else { expect(f.invalidatePage).not.toHaveBeenCalled(); expect(f.toast).toHaveBeenCalledTimes(1); expect(next.shell.rename.optimistic).toBeNull(); expect(next.shell.header?.title).toBe('Current work plan'); }
  } finally { f.held.release(jsonResponse({}, 403)); f.dispose(); }
});
