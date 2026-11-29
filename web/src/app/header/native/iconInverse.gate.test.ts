import { Match, Predicate } from 'effect';
import { describe, expect, it } from 'vitest';
import { observe, pressUndo, startHost } from '../../fk/agentSurface/host.pure';
import { context } from './actions.steps';
import { headerHostConfig } from './agentHeader';
import { shownIcon } from './iconUpdate';
import { Message } from './message';
import { init, type Model } from './model';
import { update } from './update';

const config = headerHostConfig();
const page = (icon: string | null): Model => init(context({
  icon: { pageId: 'page-runbook', space: 'one', icon, routeLifetime: 1 },
}));
const recorded = (model: Model, message: Message) => {
  const result = update(model, message);
  return { model: result.model, host: observe(config, startHost(config, model), {
    at: 0, viaAgent: !Predicate.isTagged(message, 'IconCustomSubmitted'), message, before: model, after: result.model,
    effects: config.surface.effects?.(model, message) ?? [],
  }) };
};

describe('icon inverse gate', () => {
  it('I2 Cmd-Z restores the previous emoji or no icon and skips an icon changed since', () => {
    for (const previous of [null, '📚']) {
      for (const tag of ['picked', 'custom', 'cleared'] as const) {
        const before = tag === 'custom' ? update(page(previous), Message.IconCustom({ value: '🧭' })).model : page(previous);
        if (tag === 'cleared' && previous === null) continue;
        const message = Match.value(tag).pipe(
          Match.when('picked', () => Message.IconPicked({ emoji: '🧭' })),
          Match.when('custom', () => Message.IconCustomSubmitted()),
          Match.when('cleared', () => Message.IconCleared()),
          Match.exhaustive,
        );
        const state = recorded(before, message);
        const sent = pressUndo(config, state.host, state.model, false);
        const restore = previous === null ? Message.IconCleared() : Message.IconPicked({ emoji: previous });
        expect(sent.followUps, tag).toEqual([restore]);
        expect(sent.restore).toBeNull();
        expect(state.host.undo.done.at(-1)).toMatchObject({ kind: 'inverse',
          before: { 'icon:page-runbook': previous }, after: { 'icon:page-runbook': tag === 'cleared' ? null : '🧭' } });
        const restored = update(state.model, restore);
        expect(shownIcon(restored.model)).toBe(previous);
        expect(restored.commands?.filter(command => command.name === 'HeaderSaveIcon').map(command => command.args)).toEqual([
          { pageId: 'page-runbook', icon: previous, locale: 'en' },
        ]);
        const changed = update(state.model, Message.Synced({ context: {
          ...state.model.context, icon: { pageId: 'page-runbook', space: 'one', icon: '🌳', routeLifetime: 1 },
        } })).model;
        const skipped = pressUndo(config, state.host, changed, false);
        expect(skipped.followUps).toEqual([]);
        expect(skipped.host.notice?.key).toBe('agentSurface.undo.conflict');
      }
    }
  });

  it('I10 restoring an icon does not require an open picker or the previous icon among choices', () => {
    const previous = 'custom-page-mark';
    const before = update(page(previous), Message.IconToggled()).model;
    const state = recorded(before, Message.IconPicked({ emoji: '🧭' }));
    expect(state.model.icon.open).toBe(false);
    expect(config.surface.view(state.model)).toMatchObject({ icon: { choices: [] } });
    const sent = pressUndo(config, state.host, state.model, false);
    expect(sent.followUps).toEqual([Message.IconPicked({ emoji: previous })]);
    const message = sent.followUps[0];
    if (!message) throw new Error('icon inverse was not dispatched');
    const restored = update(state.model, message);
    expect(shownIcon(restored.model)).toBe(previous);
    expect(restored.model.icon.open).toBe(false);
    expect(restored.commands?.filter(command => command.name === 'HeaderSaveIcon').map(command => command.args)).toEqual([
      { pageId: 'page-runbook', icon: previous, locale: 'en' },
    ]);
  });
});
