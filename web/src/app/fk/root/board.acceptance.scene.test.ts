// @vitest-environment jsdom
import { beforeAll, test, vi } from 'vitest';
import i18next from 'i18next';
import { Effect } from 'effect';
import { click, Command, expect, given, Mount, role, scene, selector, Subscription, text } from 'foldkit/scene';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { Message as B } from '../../../diagrams/native/model';
import { mountShellRoot } from '../shell/acceptance.steps';
import { rootScene } from './scene.steps';
import { Message } from './message';
import { boardEvent, boardMounts, boardOf, boardRoot, editMounts, editMountsEnded, modeChanged } from './board.acceptance.steps';

vi.mock('./ReactIsland', () => ({ ReactIsland: () => null }));

beforeAll(async () => { await i18next.changeLanguage('en'); });

const project = () => Command.resolveAll([{ name: 'RunNativeBoardAction', effect: Effect.succeed(Message.EffectFinished()) }, Message.EffectFinished()]);

test('BRD-163/209 native view owns mode, tool, selection affordance and history controls', () => {
  const root = boardRoot();
  scene(rootScene, given(root), ...mountShellRoot(root), Mount.resolveAll([{ name: 'NativeRouteSlot' }, Message.EffectFinished()]), boardMounts(),
    expect(role('toolbar', { name: 'Board tools' })).not.toExist(), expect(role('button', { name: 'View' })).toHaveAttr('aria-pressed', 'true'),
    click(role('button', { name: 'Edit' })), modeChanged(), editMounts(),
    expect(role('toolbar', { name: 'Board tools' })).toExist(), expect(selector('canvas')).toHaveClass('touch-none'),
    expect(role('button', { name: 'Undo' })).toBeDisabled(), expect(role('button', { name: 'Redo' })).toBeDisabled(),
    click(role('button', { name: 'Diamond' })), project(), expect(role('button', { name: 'Diamond' })).toHaveAttr('aria-pressed', 'true'),
    Subscription.emit(boardEvent(root, B.HistoryChanged({ canUndo: true, canRedo: false, skipped: 0, historyRevision: boardOf(root).historyRevision }))), project(),
    expect(role('button', { name: 'Undo' })).not.toBeDisabled(),
    click(role('button', { name: 'View' })), modeChanged(), editMountsEnded(), expect(role('toolbar', { name: 'Board tools' })).not.toExist());
});

test.each(UI_LANGUAGES)('BRD-247 undo conflict is announced in current language %s', locale => {
  const root = { ...boardRoot({ mode: 'edit', canUndo: true }), locale, language: locale };
  const t = i18next.getFixedT(locale, 'app');
  scene(rootScene, given(root), ...mountShellRoot(root), Mount.resolveAll([{ name: 'NativeRouteSlot' }, Message.EffectFinished()]), boardMounts('edit'),
    Subscription.emit(boardEvent(root, B.HistoryChanged({ canUndo: false, canRedo: false, skipped: 2, historyRevision: boardOf(root).historyRevision }))), project(),
    expect(selector('[role="status"][aria-live="polite"]')).toHaveAttr('aria-live', 'polite'),
    expect(text(String(t('routes.nativeBoard.notice.conflict')))).toExist());
});

test.each(['view', 'checking', 'unavailable'] as const)('BRD-258/261 %s hides Edit and all mutation tools', permission => {
  const root = boardRoot({ mode: 'edit', page: { ...boardOf(boardRoot()).page!, permission } });
  scene(rootScene, given(root), ...mountShellRoot(root), Mount.resolveAll([{ name: 'NativeRouteSlot' }, Message.EffectFinished()]), boardMounts(), expect(role('button', { name: 'Edit' })).not.toExist(),
    expect(role('toolbar', { name: 'Board tools' })).not.toExist(), expect(selector('canvas')).toExist());
});

test('BRD-268 a failed handoff exposes Retry and remounts a new attempt', () => {
  const root = boardRoot({ status: 'failed' });
  scene(rootScene, given(root), ...mountShellRoot(root), Mount.resolveAll([{ name: 'NativeRouteSlot' }, Message.EffectFinished()]), expect(role('alert')).toExist(), expect(selector('canvas')).not.toExist(),
    click(role('button', { name: 'Try again' })),
    Command.expectExact({ name: 'LoadNativeBoardPage', args: { generation: 1, lifetime: root.routeLifetime, branch: root.branch,
      pathname: root.location.pathname, pageId: 'board-a', space: 'eng', attempt: 2 } }, { name: 'RunNativeBoardAction' }),
    expect(text('Loading board…')).toExist(), expect(role('alert')).not.toExist(),
    Command.resolveAll([{ name: 'LoadNativeBoardPage', effect: Effect.succeed(Message.EffectFinished()) }, Message.EffectFinished()]), project());
});
