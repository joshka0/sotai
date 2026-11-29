import { Predicate,  Schema } from 'effect';
// Gate tests for the header on the agent surface (`agentHeader`), written from the failure list
// (/share/effect-folio/malleable/failure-list-m6.md, HD1–HD5) and the doc comments, not from the implementation.
// Every step goes through the header's real `update`.
import { describe, expect, it } from 'vitest';
import { observe, pressUndo, startHost, type AgentHost } from '../../fk/agentSurface/host.pure';
import { toRecording } from '../../fk/agentSurface/log.pure';
import { admit, readView, toolList } from '../../fk/agentSurface/surface.pure';
import { context } from './actions.steps';
import { headerHostConfig, headerRecordPolicy, type HeaderUi } from './agentHeader';
import { Message } from './message';
import { init, type Model } from './model';
import { update } from './update';

const config = headerHostConfig();

const NOW = 1_000_000;

const RUNNING = { durationMs: 300_000, endsAt: NOW + 300_000, pausedRemainingMs: null, startedByName: 'Ana Example', updatedAt: NOW };

/** A page in space `one` with its icon and timer; the viewer may control the timer. */
const page = (canControl = true, timer: typeof RUNNING | null = null): Model => {
  let model = init(context({
    timer: { space: 'one', pageId: 'page-runbook', routeLifetime: 1 },
    icon: { pageId: 'page-runbook', space: 'one', icon: null, routeLifetime: 1 },
  }));

  model = update(model, Message.GotTimer({ data: { timer, rev: 1, canControl, offsetMs: 0 }, now: NOW })).model;

  return model;
};

/** No page open: the header has no icon and no timer control. */
const noPage = (): Model => init(context({ timer: null, icon: null }));

type Host = AgentHost<Model, Message, HeaderUi>;

const apply = (host: Host, model: Model, message: Message, viaAgent: boolean, asSystem = false) => {
  const effects = config.surface.effects?.(model, message) ?? [];
  const after = update(model, message).model;

  return { host: observe(config, host, { at: 0, viaAgent, asSystem, message, before: model, after, effects }), model: after };
};

/** The agent calls a header tool: admitted first, then applied. */
const agent = (state: { host: Host; model: Model }, tool: string, args: Schema.Json = {}) => {
  const admission = admit(config.surface, state.model, { name: `header.${tool}`, args });

  if (!Predicate.isTagged(admission, 'Accepted')) throw new Error(`${tool} refused: ${admission.refusal.reason}`);

  return apply(state.host, state.model, admission.message, true);
};

const cmdZ = (state: { host: Host; model: Model }) => {
  const result = pressUndo(config, state.host, state.model, false);
  let next = { host: result.host, model: state.model };

  if (result.restore) next = apply(next.host, next.model, result.restore, false, true);
  for (const message of result.followUps) next = apply(next.host, next.model, message, false, true);

  return { ...next, notice: result.host.notice, followUps: result.followUps };
};

const names = (model: Model) => toolList(config.surface, model).map(tool => tool.name);

describe('header agent surface (failure list HD1–HD5)', () => {
  it('HD1 decisions, role changes, MarkedRead, replies and clock messages are not tools', () => {
    const model = update(update(page(true, RUNNING), Message.BellToggled()).model, Message.IconToggled()).model;

    const hidden = [
      Message.Decision({ id: 'n1', requestId: 'r1', approve: true }), Message.ChangedRole({ id: 'n1', role: 'editor' }), Message.MarkedRead(),
      Message.GotNotifications({ list: null }), Message.NotificationsRefreshed({ opening: 1, ok: true }), Message.Decided({ id: 'n1', text: null }),
      Message.LoadedMore({ generation: 0, items: [], cursor: null }), Message.GotTimer({ data: null, now: NOW }), Message.TimerBeat({ sequence: 1, now: NOW }),
      Message.TimerActed(), Message.TimerChimed(), Message.FlashEnded({ sequence: 1 }), Message.IconSaved({ pageId: 'page-runbook', text: null }),
      Message.FavoritesLoaded({ emojis: null }), Message.Synced({ context: model.context }), Message.GotConnectivity({ state: 'online', running: false, locals: [], dirty: 0, refused: 0 }),
      Message.AudioChanged({ muted: true }), Message.EffectFinished(),
    ];

    for (const message of hidden) {
      // SAFETY: The screen policy uses tagged Message schemas; observations and tour steps carry those screen messages.
      const { _tag, ...args } = message as Schema.TaggedStruct<string, {}>['Type'];
      expect(names(model), _tag).not.toContain(`header.${_tag}`);
      const admission = admit(config.surface, model, { name: `header.${_tag}`, args });
      expect(Predicate.isTagged(admission, 'Refused') && admission.refusal.code, _tag).toBe('hidden');
    }
  });

  it('HD2 a control not drawn is refused at admission; a timer control the person may not use is not listed', () => {
    const argsOf = new Map(Object.entries({
      BellClosed: { restoreFocus: false }, TimerClosed: { restoreFocus: false }, IconClosed: { restoreFocus: false }, ClosedConnectivity: { restoreFocus: false },
      IconQuery: { value: 'x' }, IconPicked: { emoji: '😀' }, FavoriteToggled: { emoji: '😀' }, PickedPreset: { minutes: 5 }, TimerAction: { action: 'add' },
      ChangedCustom: { field: 'minutes', value: '5' },
    } satisfies Readonly<Record<string, Partial<Message>>>));

    const refused = (model: Model, tool: string) => expect(admit(config.surface, model, { name: `header.${tool}`, args: argsOf.get(tool) ?? {} })._tag, tool).toBe('Refused');
    // Popups closed: their inner controls are not drawn.
    const closed = page(true, RUNNING);

    for (const tool of ['BellClosed', 'TimerClosed', 'IconClosed', 'IconQuery', 'IconPicked', 'IconCleared', 'FavoriteToggled', 'ClosedConnectivity', 'ToggledConnectivity',
      'ChangedCustom', 'PickedPreset', 'StartedCustom', 'TimerAction']) refused(closed, tool);
    // No page open: no icon picker and no timer.
    const none = noPage();

    for (const tool of ['IconToggled', 'IconQuery', 'IconPicked', 'IconCleared', 'FavoriteToggled', 'TimerToggled', 'TimerClosed', 'ChangedCustom', 'PickedPreset', 'StartedCustom', 'TimerAction'])
      refused(none, tool);
    // A guest who may not control the timer: the start and control tools are not listed, and are refused even with the panel open.
    const guest = update(page(false, RUNNING), Message.TimerToggled()).model;
    expect(guest.timer.open).toBe(true);

    for (const tool of ['ChangedCustom', 'PickedPreset', 'StartedCustom', 'TimerAction']) {
      expect(names(guest), tool).not.toContain(`header.${tool}`);
      refused(guest, tool);
    }

    // The control is drawn: the same tool is admitted.
    expect(admit(config.surface, closed, { name: 'header.IconToggled', args: {} })._tag).toBe('Accepted');
    expect(admit(config.surface, update(closed, Message.TimerToggled()).model, { name: 'header.TimerAction', args: { action: 'add' } })._tag).toBe('Accepted');
  });

  it('HD3 Cmd-Z closes a picker or timer the agent opened and inverts an icon save; mark read and timer actions stay barriers', () => {
    let state = { host: startHost(config, page(true, RUNNING)), model: page(true, RUNNING) };
    state = agent(state, 'IconToggled');
    expect(state.model.icon.open).toBe(true);
    let undone = cmdZ(state);
    expect(undone.model.icon.open).toBe(false);
    state = agent(undone, 'TimerToggled');
    expect(state.model.timer.open).toBe(true);
    undone = cmdZ(state);
    expect(undone.model.timer.open).toBe(false);

    state = agent(agent(undone, 'IconToggled'), 'IconPicked', { emoji: '😀' });
    expect(state.host.undo.done.at(-1)?.kind).toBe('inverse');
    undone = cmdZ(state);
    expect(undone.followUps).toEqual([Message.IconCleared()]);
    expect(undone.model.icon.pending).toEqual({ icon: null });
    expect(undone.notice?.key).toBe('agentSurface.undo.sent');

    state = agent(agent(undone, 'TimerToggled'), 'TimerAction', { action: 'add' });
    undone = cmdZ(state);
    expect(undone.notice?.key).toBe('agentSurface.undo.barrier');

    const unread = update(page(), Message.GotNotifications({ list: { items: [], unread: 2, nextCursor: null } })).model;
    state = agent({ host: startHost(config, unread), model: unread }, 'BellToggled');
    expect(state.model.bell.open).toBe(true);
    undone = cmdZ(state);
    expect(undone.notice?.key).toBe('agentSurface.undo.barrier');
    expect(undone.model.bell.open).toBe(true);
  });

  it('HD4 the read view and the recording hold no notification text or page title of another space', () => {
    const person = { id: 'u2', name: 'Bo Example' };

    const items = [
      { id: 'n1', kind: 'comment_reply' as const, createdAt: '2026-11-01T00:00:00.000Z', readAt: null,
        comment: { commentId: 'c1', threadId: 't1', pageId: 'p1', space: 'one', pageTitle: 'Own page title', author: person, excerpt: 'Own excerpt text' } },
      { id: 'n2', kind: 'comment_mention' as const, createdAt: '2026-11-01T00:00:00.000Z', readAt: null,
        comment: { commentId: 'c2', threadId: 't2', pageId: 'p2', space: 'other', pageTitle: 'Foreign page title', author: person, excerpt: 'Foreign excerpt text' } },
      { id: 'n3', kind: 'access_request' as const, createdAt: '2026-11-01T00:00:00.000Z', readAt: null,
        accessRequest: { id: 'r3', space: 'other', spaceName: 'Foreign space name', requester: person, status: 'pending' as const, createdAt: '2026-11-01T00:00:00.000Z' } },
    ];

    let model = update(page(), Message.GotNotifications({ list: { items, unread: 0, nextCursor: null } })).model;
    model = update(model, Message.BellToggled()).model;
    model = update(model, Message.NotificationsRefreshed({ opening: model.bell.openings, ok: true })).model;
    const view = JSON.stringify(readView(config.surface, model));
    expect(view).toContain('Own page title');

    for (const foreign of ['Foreign page title', 'Foreign excerpt text', 'Foreign space name']) expect(view).not.toContain(foreign);

    let state = { host: startHost(config, model), model };
    state = apply(state.host, state.model, Message.GotNotifications({ list: { items, unread: 0, nextCursor: null } }), false);
    state = agent(state, 'BellClosed', { restoreFocus: false });
    const recording = JSON.stringify(toRecording(headerRecordPolicy, state.host.log));

    for (const text of ['Own excerpt text', 'Foreign page title', 'Foreign excerpt text', 'Foreign space name']) expect(recording).not.toContain(text);
  });

  it('HD5 the header RestoredUi is neither a tool nor a person tag', () => {
    const model = page(true, RUNNING);
    expect(names(model)).not.toContain('header.RestoredUi');
    const admission = admit(config.surface, model, { name: 'header.RestoredUi', args: { space: 'one', patch: { iconOpen: true } } });
    expect(Predicate.isTagged(admission, 'Refused') && admission.refusal.code).toBe('hidden');
    expect(headerRecordPolicy.personTags.has('RestoredUi')).toBe(false);
    const restored = apply(startHost(config, model), model, Message.RestoredUi({ space: 'one', patch: { iconOpen: true } }), false);
    expect(restored.host.log.entries.at(-1)?.origin).toBe('system');
    expect(restored.host.undo.done).toEqual([]);
  });
});
