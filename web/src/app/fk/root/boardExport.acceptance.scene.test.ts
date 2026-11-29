// @vitest-environment jsdom
import { beforeAll, expect as check, test, vi } from 'vitest';
import { Effect } from 'effect';
import i18next from 'i18next';
import { click, Command, expect, given, Mount, role, scene, Subscription, text } from 'foldkit/scene';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { Message as B } from '../../../diagrams/native/model';
import { boardEvent, boardMounts, boardOf, boardRoot } from './board.acceptance.steps';
import { mountShellRoot } from '../shell/acceptance.steps';
import { rootScene } from './scene.steps';
import { Message } from './message';
import { update } from './update';

vi.mock('./ReactIsland', () => ({ ReactIsland: () => null }));

beforeAll(async () => { await i18next.changeLanguage('en'); });

const routeSlot = () => Mount.resolveAll([{ name: 'NativeRouteSlot' }, Message.EffectFinished()]);

const settle = () => Command.resolveAll(
  [{ name: 'RunNativeBoardAction', effect: Effect.succeed(Message.EffectFinished()) }, Message.EffectFinished()],
  [{ name: 'RunNativeBoardAction', effect: Effect.succeed(Message.EffectFinished()) }, Message.EffectFinished()],
);

test.each(['svg', 'png'] as const)('BRD-176/178 View mode exposes %s export, disables both while pending and recovers on failure', format => {
  const root = boardRoot({ cameraZoom: 1 }); const label = format === 'svg' ? 'Download SVG' : 'Download PNG';
  scene(rootScene, given(root), ...mountShellRoot(root), routeSlot(), boardMounts(), click(role('button', { name: label })),
    Command.expectExact({ name: 'RunNativeBoardAction', args: { generation: 1, lifetime: root.routeLifetime, attempt: 1, action: { _tag: 'Export', format, attempt: 1 } } },
      { name: 'RunNativeBoardAction', args: { generation: 1, lifetime: root.routeLifetime, attempt: 1, action: { _tag: 'Project' } } }), settle(),
    expect(role('button', { name: 'Download SVG' })).toBeDisabled(), expect(role('button', { name: 'Download PNG' })).toBeDisabled(), expect(text('Exporting board…')).toExist(),
    Subscription.emit(boardEvent(root, B.ExportFinished({ attempt: 0, ok: true }))), expect(text('Exporting board…')).toExist(),
    Subscription.emit(boardEvent(root, B.ExportFinished({ attempt: 1, ok: false }))), settle(),
    expect(text('The board could not be exported.')).toExist(), expect(role('button', { name: label })).not.toBeDisabled(), expect(text('Exporting board…')).not.toExist());
});

test.each(UI_LANGUAGES)('BRD-178 export failure uses current locale %s', locale => {
  const root = { ...boardRoot({ notice: 'exportFailed' }), locale, language: locale };
  scene(rootScene, given(root), ...mountShellRoot(root), routeSlot(), boardMounts(), expect(text(String(i18next.getFixedT(locale, 'app')('routes.nativeBoard.notice.exportFailed')))).toExist());
});

test('BRD-093/272 camera and exports are disabled while fonts are pending or a gesture owns the canvas', () => {
  const root = boardRoot({ cameraZoom: 1, fontsPending: true });
  scene(rootScene, given(root), ...mountShellRoot(root), routeSlot(), boardMounts(), expect(role('button', { name: 'Zoom in' })).toBeDisabled(), expect(role('button', { name: 'Fit to screen' })).toBeDisabled(),
    expect(role('button', { name: 'Download SVG' })).toBeDisabled(), expect(role('button', { name: 'Download PNG' })).toBeDisabled());
  const busy = boardRoot({ cameraZoom: 1, mode: 'edit', gesture: { pointerId: 1, target: null, start: { x: 0, y: 0 }, current: { x: 10, y: 10 } } });
  scene(rootScene, given(busy), ...mountShellRoot(busy), routeSlot(), boardMounts('edit'), expect(role('button', { name: 'Zoom in' })).toBeDisabled());
});

test.each(['zoomIn', 'zoomOut', 'resetZoom', 'fit'] as const)('BRD-093 root dispatches %s in View mode without a durable edit', operation => {
  const root = boardRoot({ cameraZoom: 1 }); const result = update(root, boardEvent(root, B.CameraRequested({ operation })));
  check((result.commands ?? []).map(c => c.args)).toEqual([
    check.objectContaining({ action: { _tag: 'Camera', operation } }), check.objectContaining({ action: { _tag: 'Project' } }),
  ]); check(boardOf(result.model)).toEqual(boardOf(root));
});
