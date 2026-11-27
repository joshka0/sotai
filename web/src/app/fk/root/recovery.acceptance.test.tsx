// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { installSession } from '../session/unauthorized';
import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import * as Y from 'yjs';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { persistYDoc } from '../../offline/ydocPersistence';
import { discardVolatilePages, volatilePageIds } from '../../offline/retirementRecovery';
import { SessionResources } from '../session/resources';
import { IslandBridge } from './bridge';
import { ReactIsland } from './ReactIsland';
import { islandInputs, rootAt } from './acceptance.steps';
import type { Model } from './model';

beforeEach(() => { installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner'); });

beforeEach(() => { vi.stubGlobal('indexedDB', undefined); });

afterEach(async () => { cleanup(); discardVolatilePages(volatilePageIds()); vi.unstubAllGlobals(); await i18next.changeLanguage('en'); });

async function volatile(id: string) { const doc = new Y.Doc(); const p = persistYDoc(id, doc); doc.getText('content').insert(0, 'unsynced'); await p.destroy(); doc.destroy(); }

function show(recovery: 'retry' | 'volatile' | 'uncertain' | 'reload', previous = false) {
  const bridge = new IslandBridge(); const resources = new SessionResources(() => {}); const events = vi.fn(); bridge.bind(events);

  const model: Model = { ...rootAt('/trash'), auth: { generation: 1, sequence: 2, pending: false,
    phase: previous ? { _tag: 'PreviousReleaseFailed', recovery } : { _tag: 'Retiring', generation: 1, reason: 'Logout', released: false, failed: true, recovery } } };

  const target = document.createElement('div'); document.body.append(target); bridge.attach(target); bridge.observe(model); bridge.publish(islandInputs(model));
  const view = render(<ReactIsland bridge={bridge} resources={resources} instance="acceptance" />);

  return { bridge, resources, events, close: () => { view.unmount(); bridge.dispose(); target.remove(); } };
}

for (const language of UI_LANGUAGES) for (const recovery of ['retry', 'volatile', 'uncertain', 'reload'] as const) {
  test(`S3A2-123/128/134 ${language} ${recovery} screen exposes only safe actions`, async () => {
    await i18next.changeLanguage(language); await volatile('screen-page');
    const current = show(recovery); const t = i18next.getFixedT(language, 'app');

    try {
      expect(screen.getByRole('alert').textContent).toContain(t(recovery === 'retry' ? 'auth.retirementFailed' : recovery === 'volatile' ? 'auth.retirementVolatile' : recovery === 'uncertain' ? 'auth.retirementUncertain' : 'auth.retirementReload'));
      expect(screen.getByRole('button', { name: t(recovery === 'reload' ? 'newVersion.reload' : 'auth.retry') })).toBeTruthy();
      expect(screen.queryByRole('button', { name: t('auth.retirementDiscard') }) !== null).toBe(recovery === 'volatile');
      expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    } finally { current.close(); }
  });
}

for (const previous of [false, true]) test(`S3A2-125/134/135 discard confirmation counts pages, cancellation retains all, confirmation signs out (${previous ? 'remount' : 'current'})`, async () => {
  await i18next.changeLanguage('en'); await volatile('one'); await volatile('two'); const current = show('volatile', previous);

  try {
    fireEvent.click(screen.getByRole('button', { name: 'Discard and sign out' }));
    let dialog = screen.getByRole('alertdialog', { name: 'Discard and sign out' }); expect(dialog.textContent).toContain('2 pages');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' })); expect(volatilePageIds()).toEqual(new Set(['one', 'two']));
    expect(current.events.mock.calls.some(([event]) => event._tag === 'Session')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Discard and sign out' }));
    dialog = screen.getByRole('alertdialog', { name: 'Discard and sign out' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard and sign out' }));
    expect(volatilePageIds().size).toBe(0);
    expect(current.events).toHaveBeenCalledWith({ _tag: 'Session', message: previous ? { _tag: 'RetryPreviousRelease' } : { _tag: 'DiscardRelease', generation: 1 } });
  } finally { current.close(); }
});

test('S3A2-134/137 a new memory-only page requires a fresh confirmation before any discard', async () => {
  await i18next.changeLanguage('en'); await volatile('one'); const current = show('volatile');

  try {
    fireEvent.click(screen.getByRole('button', { name: 'Discard and sign out' }));
    await volatile('two');
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard and sign out' }));
    expect(volatilePageIds()).toEqual(new Set(['one', 'two'])); expect(screen.getByRole('alertdialog').textContent).toContain('2 pages');
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard and sign out' })); expect(volatilePageIds().size).toBe(0);
  } finally { current.close(); }
});

test('S3A2-128 Reload waits for retention and returns to Retry if retention fails', async () => {
  await i18next.changeLanguage('en'); const current = show('reload'); let reject = (_: Error) => {};

  const held = new Promise<void>((_, fail) => { reject = fail; }); vi.spyOn(current.resources, 'confirmRetention').mockReturnValue(held);

  try {
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(screen.getByRole('button', { name: 'Reload' }).hasAttribute('disabled')).toBe(true);
    expect(current.events.mock.calls.some(([event]) => event._tag === 'Session')).toBe(false);
    await act(async () => reject(new Error('storage unavailable')));
    await waitFor(() => expect(current.events).toHaveBeenCalledWith({ _tag: 'Session', message: { _tag: 'ReloadBlocked', generation: 1, recovery: 'retry' } }));
  } finally { current.close(); }
});
