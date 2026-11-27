// @vitest-environment jsdom
// Gate tests for the agent host (`host.pure`), written from the failure list (H1–H11), not from the implementation.
// A toy screen: rows that open and close, a star (a server effect), data replies, a space switch, and one form.
import { Schema, Predicate,  Match } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import { announcement, observe, pressUndo, startHost, type AgentHost, type HostConfig } from './host.pure';
import { type PlanInput, type TourPolicy } from './tour.pure';
import { advanceTour, checkTour, type TourScreens } from './tours.pure';
import { authenticated, rootAt } from '../root/acceptance.steps';
import { update as rootUpdate } from '../root/update';
import { startedTour, tourOf, withTourAnnouncement } from '../root/tourHost';
import { sidebarView } from '../../sidebar/page/agentPolicy';
import { Message as SidebarMessage } from '../../sidebar/page/message';

const Message = defineMessageUnion({
  Toggled: { id: Schema.String },
  Starred: {},
  Replied: { open: Schema.Array(Schema.String) },
  SwitchedSpace: { space: Schema.String },
  Named: { name: Schema.String },
  Restored: { open: Schema.Array(Schema.String) },
  RestoredForm: { name: Schema.String },
});

type Msg = typeof Message.Type;

type Model = { space: string; open: string[]; starred: boolean; form: { name: string } | null };

type Ui = { open: string[] };

const update = (model: Model, message: Msg): Model => {
  return Match.value(message).pipe(
    Match.tag('Toggled', (message) => ({ ...model, open: model.open.includes(message.id) ? model.open.filter(id => id !== message.id) : [...model.open, message.id] })),
    Match.tag('Starred', (_message) => ({ ...model, starred: !model.starred })),
    Match.tag('Replied', 'Restored', (message) => ({ ...model, open: [...message.open] })),
    Match.tag('SwitchedSpace', (message) => ({ ...model, space: message.space })),
    Match.tag('Named', 'RestoredForm', (message) => model.form ? { ...model, form: { name: message.name } } : model),
    Match.exhaustive,
  );
};

const effectsOf = (message: Msg): string[] => Predicate.isTagged(message, 'Starred') ? ['SaveStar'] : [];

const surface = {
  screen: 'toy',
  exposures: {
    Toggled: { variant: Message.Toggled, description: 'Open or close a row.' },
    Starred: { variant: Message.Starred, description: 'Star the page.' },
    Named: { variant: Message.Named, description: 'Fill the name field.' },
  },
  view: (model: Model) => ({ open: model.open, starred: model.starred, form: model.form }),
  effects: (_model: Model, message: Msg) => effectsOf(message),
};

const config: HostConfig<Model, Msg, Ui> = {
  surface,
  record: { screen: 'toy', scrubModel: model => model, scrubMessage: message => message, personTags: new Set(['Toggled', 'Starred', 'SwitchedSpace', 'Named']) },
  tour: { surface, personSteps: {}, typing: {}, step: update },
  ui: model => ({ open: model.open }),
  restore: (_model, patch) => {
    const open = patch.open ?? [];

    return Message.Restored({ open: [...open] });
  },
  scope: model => model.space,
  form: {
    form: model => model.form ? { id: 'name-form', fields: { name: model.form.name } } : null,
    fieldTags: new Set(['Named']),
    restore: (_model, _id, patch) => Message.RestoredForm({ name: String(patch.name ?? '') }),
    secrets: {},
  },
};

type Host = AgentHost<Model, Msg, Ui>;

const START: Model = { space: 'one', open: [], starred: false, form: { name: '' } };

let clock = 0;

/** The screen takes one message; the host observes it. */
const take = (state: { host: Host; model: Model }, message: Msg, viaAgent = false) => {
  const after = update(state.model, message);

  const host = observe(config, state.host, {
    at: clock++, viaAgent, message, before: state.model, after, effects: effectsOf(message),
  });

  return { host, model: after };
};

const begin = (model: Model = START) => ({ host: startHost(config, model), model });

const takeAll = (state: { host: Host; model: Model }, messages: ReadonlyArray<readonly [Msg, boolean?]>) =>
  messages.reduce((current, [message, viaAgent]) => take(current, message, viaAgent ?? false), state);

/** Cmd-Z, then the caller applies the restore message as `system` (not via the agent). */
const cmdZ = (state: { host: Host; model: Model }, redo = false) => {
  const result = pressUndo(config, state.host, state.model, redo);
  let next = { host: result.host, model: state.model };

  if (result.restore) next = take(next, result.restore);

  for (const message of result.followUps) next = take(next, message);

  return { ...next, result };
};

const tourPolicy: TourPolicy<Model, Msg> = { surface, personSteps: {}, typing: {}, step: update };

const toyScreens = (model: Model): TourScreens<'toy', Model, Msg> => ({
  screenOf: tool => tool.startsWith('toy.') ? 'toy' : null,
  shown: key => key === 'toy' ? { policy: tourPolicy, model } : null,
});

const tourPlan = (...ids: string[]): PlanInput => ({
  question: 'How do I open the rows?',
  steps: ids.map(id => ({ tool: 'toy.Toggled', args: { id }, say: `Open ${id}.` })),
});

const startToyTour = (model: Model, ...ids: string[]) => {
  const checked = checkTour(toyScreens(model), tourPlan(...ids));
  if (!checked.ok) throw new Error(`Toy tour refused: ${checked.refusal.reason}`);
  return checked.tour;
};

describe('agent host gate', () => {
  it('H1: a data reply keeps the notice and makes no undo step', () => {
    const withNotice = cmdZ(begin());
    expect(withNotice.host.notice?.key).toBe('agentSurface.undo.nothing');
    const replied = take(withNotice, Message.Replied({ open: ['from-server'] }));
    expect(replied.host.notice).toEqual(withNotice.host.notice);
    expect(replied.host.noticeSeq).toBe(withNotice.host.noticeSeq);
    expect(replied.host.undo.done).toEqual(withNotice.host.undo.done);
    expect(replied.host.log.entries.at(-1)?.origin).toBe('system');
  });

  it('H2: a person or an agent step clears the notice', () => {
    const withNotice = cmdZ(begin());
    expect(withNotice.host.notice).not.toBeNull();
    expect(take(withNotice, Message.Toggled({ id: 'a' })).host.notice).toBeNull();
    expect(take(withNotice, Message.Toggled({ id: 'a' }), true).host.notice).toBeNull();
  });

  it('H3: a step into another space empties undo and stage and is not itself an undo step', () => {
    const filled = takeAll(begin(), [[Message.Toggled({ id: 'a' })], [Message.Named({ name: 'Draft' }), true]]);
    expect(filled.host.undo.done.length).toBeGreaterThan(0);
    expect(filled.host.stage).not.toBeNull();
    const undone = cmdZ(takeAll(filled, [[Message.Toggled({ id: 'b' })]]));
    expect(undone.host.undo.undone.length).toBeGreaterThan(0);
    const moved = take(undone, Message.SwitchedSpace({ space: 'two' }));
    expect(moved.host.undo).toEqual({ done: [], undone: [] });
    expect(moved.host.stage).toBeNull();
    // The next Cmd-Z finds nothing: neither the old space's steps nor the switch itself.
    expect(pressUndo(config, moved.host, moved.model, false).restore).toBeNull();
    expect(pressUndo(config, moved.host, moved.model, false).host.notice?.key).toBe('agentSurface.undo.nothing');
  });

  it('H4: Cmd-Z on a local entry returns the restore message, and applying it does not grow the stack', () => {
    const opened = takeAll(begin(), [[Message.Toggled({ id: 'a' })], [Message.Toggled({ id: 'b' })]]);
    expect(opened.host.undo.done).toHaveLength(2);
    const result = pressUndo(config, opened.host, opened.model, false);
    expect(result.restore).toEqual(Message.Restored({ open: ['a'] }));
    expect(result.host.notice?.key).toBe('agentSurface.undo.undone');
    const applied = take({ host: result.host, model: opened.model }, result.restore!);
    expect(applied.model.open).toEqual(['a']);
    expect(applied.host.undo.done).toHaveLength(1);
    expect(applied.host.undo.undone).toHaveLength(1);
    expect(applied.host.log.entries.at(-1)?.origin).toBe('system');
    // Redo brings it back, and applying the redo does not grow the stack either.
    const redone = cmdZ(applied, true);
    expect(redone.result.host.notice?.key).toBe('agentSurface.undo.redone');
    expect(redone.model.open).toEqual(['a', 'b']);
    expect(redone.host.undo.done).toHaveLength(2);
    expect(redone.host.undo.undone).toHaveLength(0);
  });

  it('H5: Cmd-Z on a barrier (a star) returns no restore message and says so', () => {
    const starred = takeAll(begin(), [[Message.Toggled({ id: 'a' })], [Message.Starred()]]);
    const result = pressUndo(config, starred.host, starred.model, false);
    expect(result.restore).toBeNull();
    expect(result.followUps).toEqual([]);
    expect(result.host.notice).toEqual({ key: 'agentSurface.undo.barrier', values: { tag: 'Starred' } });
    // The next Cmd-Z goes on with the step before the star.
    expect(pressUndo(config, result.host, starred.model, false).restore).toEqual(Message.Restored({ open: [] }));
  });

  it('H6: two Cmd-Z in a row with the same notice are both announced', () => {
    const first = cmdZ(begin());
    const second = cmdZ(first);
    expect(first.host.notice?.key).toBe(second.host.notice?.key);
    expect(second.host.noticeSeq).toBeGreaterThan(first.host.noticeSeq);
    expect(announcement(first.host, second.host)).toEqual(second.host.notice);
    // Two undos that both say "Undone".
    const opened = takeAll(begin(), [[Message.Toggled({ id: 'a' })], [Message.Toggled({ id: 'b' })]]);
    const undoA = cmdZ(opened);
    const undoB = cmdZ(undoA);
    expect(undoA.result.host.notice?.key).toBe('agentSurface.undo.undone');
    expect(undoB.result.host.notice?.key).toBe('agentSurface.undo.undone');
    expect(announcement(undoA.host, undoB.result.host)).toEqual(undoB.result.host.notice);
  });

  it('H7: a host notice is announced independently of tour announcements, and unchanged tours emit none', () => {
    const base = begin();
    const notice = { key: 'agentSurface.undo.undone' };
    const after: Host = { ...base.host, notice, noticeSeq: base.host.noticeSeq + 1 };
    expect(announcement(base.host, after)).toEqual(notice);

    const root = rootUpdate(rootAt('/s/one'), authenticated()).model;
    const items = root.sidebar ? sidebarView(root.sidebar.model) : null;
    const plan: PlanInput = {
      question: 'Home?',
      steps: [{ tool: 'sidebar.HomeClicked', say: 'Click Home.' }],
    };
    expect(items).not.toBeNull();
    const started = startedTour(root, plan);
    const unchanged = withTourAnnouncement(started, { model: started });
    expect(unchanged.commands ?? []).toEqual([]);
  });

  it('H8: the tour moving to its next step, and finishing, is announced', async () => {
    await i18next.changeLanguage('en');
    const root = rootUpdate(rootAt('/s/one'), authenticated()).model;
    const plan: PlanInput = {
      question: 'Go home twice?',
      steps: [
        { tool: 'sidebar.HomeClicked', say: 'First.' },
        { tool: 'sidebar.HomeClicked', say: 'Second.' },
      ],
    };
    const started = startedTour(root, plan);
    const startAnn = withTourAnnouncement(root, { model: started });
    expect(startAnn.commands).toHaveLength(1);

    const t1 = tourOf(started)!;
    const step2Model = { ...started, tour: { reporter: started.session!.reporter, builtIn: null, tour: { ...t1, state: { ...t1.state, at: 1 } } } };
    const stepAnn = withTourAnnouncement(started, { model: step2Model });
    expect(stepAnn.commands).toHaveLength(1);
    expect(JSON.stringify(stepAnn.commands![0])).toContain('Step 2 of 2');

    const t2 = tourOf(step2Model)!;
    const doneModel = { ...step2Model, tour: { reporter: started.session!.reporter, builtIn: null, tour: { ...t2, state: { ...t2.state, at: 2, status: 'done' as const } } } };
    const doneAnn = withTourAnnouncement(step2Model, { model: doneModel });
    expect(doneAnn.commands).toHaveLength(1);
    expect(JSON.stringify(doneAnn.commands![0])).toContain('Tour finished.');
  });

  it('H9: the log entry and the undo entry of one message share its index', () => {
    const state = takeAll(begin(), [
      [Message.Replied({ open: ['x'] })], [Message.Replied({ open: [] })],
      [Message.Toggled({ id: 'a' })], [Message.Replied({ open: ['a', 'y'] })], [Message.Toggled({ id: 'y' }), true],
    ]);

    const entries = state.host.log.entries;
    const undoEntries = state.host.undo.done;
    expect(undoEntries.map(entry => entry.tag)).toEqual(['Toggled', 'Toggled']);

    for (const entry of undoEntries) {
      const logged = entries.find(item => item.index === entry.index);
      expect(logged, `log entry ${entry.index}`).toBeDefined();
      expect(logged!.tag).toBe(entry.tag);
      expect(logged!.origin).toBe(entry.origin);
    }

    expect(undoEntries.map(entry => entry.index)).toEqual([2, 4]);
  });

  it('H10: an agent message does not advance the tour; the person\'s does', () => {
    const tour = startToyTour(START, 'a', 'b');
    const msg = Message.Toggled({ id: 'a' });
    const after = update(START, msg);
    const byAgent = advanceTour(tour, 'toy', tourPolicy, { origin: 'agent', message: msg, before: START, after });
    expect(byAgent.state).toMatchObject({ at: 0, status: 'running' });
    const reply = Message.Replied({ open: ['a'] });
    const bySystem = advanceTour(tour, 'toy', tourPolicy, { origin: 'system', message: reply, before: START, after: update(START, reply) });
    expect(bySystem.state).toMatchObject({ at: 0, status: 'running' });
    const byPerson = advanceTour(tour, 'toy', tourPolicy, { origin: 'person', message: msg, before: START, after });
    expect(byPerson.state).toMatchObject({ at: 1, status: 'running' });
  });

  it('H11: startedTour while a tour runs replaces it', () => {
    const root = rootUpdate(rootAt('/s/one'), authenticated()).model;
    const first = startedTour(root, { question: 'First?', steps: [{ tool: 'sidebar.HomeClicked', say: 'Step 1.' }, { tool: 'sidebar.HomeClicked', say: 'Step 2.' }] });
    const secondPlan: PlanInput = { question: 'Second?', steps: [{ tool: 'sidebar.HomeClicked', say: 'Only step.' }] };
    const replaced = startedTour(first, secondPlan);
    const tour = tourOf(replaced)!;
    expect(tour.state).toMatchObject({ at: 0, status: 'running' });
    expect(tour.state.plan.question).toBe('Second?');
    expect(tour.state.plan.steps).toHaveLength(1);
    const ann = withTourAnnouncement(first, { model: replaced });
    expect(ann.commands).toHaveLength(1);
    expect(SidebarMessage.HomeClicked.make({})).toBeDefined();
  });
});
