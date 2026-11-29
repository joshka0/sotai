import { Schema } from 'effect';
import { StarredPage as StarredPageConstructor } from './schemas';
import { Dialogs as DialogsConstructor } from './model';
import { Popup as PopupConstructor } from './model';
import { describe, expect, it } from 'vitest';
import { checkPlan, advance, startTour, stepAvailable, type PlanInput } from '../../fk/agentSurface/tour.pure';
import { record, startLog, modelAt, toRecording } from '../../fk/agentSurface/log.pure';
import { fixtureModel } from './agentFixture';
import { sidebarRecordPolicy, sidebarTourPolicy, sidebarUi } from './agentRecord';
import { newRun, step, TASKS } from './agentTasks';
import { sidebarPolicy } from './agentPolicy';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

const PopupVariants = PopupConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const DialogsVariants = DialogsConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const StarredPageVariants = StarredPageConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const deletePlan: PlanInput = { question: 'How do I delete the page Onboarding checklist?', steps: [
  { tool: 'sidebar.OpenedPopup', args: { popup: PopupVariants.RowMore.make({ id: 'p-onboarding', scope: 'tree' }) }, say: 'Open the row menu.' },
  { tool: 'sidebar.PickedItem', args: { item: 'row:delete' }, say: 'Choose Delete.' },
  { tool: 'sidebar.SubmittedDialog', say: 'Confirm the deletion.' },
] };

const renamePlan: PlanInput = { question: 'How do I rename Style guide to Writing guide?', steps: [
  { tool: 'sidebar.OpenedPopup', args: { popup: PopupVariants.RowMore.make({ id: 'p-style', scope: 'tree' }) }, say: 'Open the row menu.' },
  { tool: 'sidebar.PickedItem', args: { item: 'row:rename' }, say: 'Choose Rename.' },
  { tool: 'sidebar.EditedRename', args: { draft: 'Writing guide' }, say: 'Type Writing guide.' },
  { tool: 'sidebar.CommittedRename', say: 'Press Enter.' },
] };

/** A message forged from JSON text, tag-only or of an unknown tag, to check the recording allow-list. Never dispatched. */
const forged = (text: string): Message => {
  // SAFETY: Not a real Message on purpose: the record policy must scrub or deny any value it is given.
  return Schema.decodeSync(Schema.fromJsonString(Schema.Json))(text) as Message;
};

const scrub = (message: Message, model: Model = fixtureModel()) => sidebarRecordPolicy.scrubMessage(message, model);

describe('sidebar recording policy', () => {
  it('keeps only the open space, clears sensitive surfaces, preserves rename and is idempotent', () => {
    const fixture = fixtureModel();

    const model: Model = { ...fixture,
      dialog: DialogsVariants.Report.make({ message: 'private report', screenshot: { name: 'private.png', previewUrl: 'blob:private' }, error: null, attachReplay: false, replayInfo: false, pending: false }),
      pick: { purpose: 'upload', rowId: null }, rename: { id: 'p-style', draft: 'Writing guide', committing: false },
      guestEntries: [{ id: 'p-style', kind: 'page', path: 'guides/style-guide.md', title: 'Style guide', role: 'viewer', canCreate: false }],
    };

    const clean = sidebarRecordPolicy.scrubModel(model);
    expect(clean.dialog).toBeNull();
    expect(clean.pick).toBeNull();
    expect(clean.rename).toEqual(model.rename);
    expect(clean.guestEntries).toEqual(model.guestEntries);
    expect(clean.context.memberships).toEqual({ one: 'editor' });
    expect(clean.spaces?.map(space => space.slug)).toEqual(['one']);
    expect(clean.stars).toEqual({ spaces: [], pages: ['p-roadmap'] });
    expect(clean.starredPages).toEqual({});
    expect(clean.changes?.map(change => change.id)).toEqual(['c-1']);
    expect(JSON.stringify(clean)).not.toMatch(/finance|salary|private report|private.png/);
    expect(sidebarRecordPolicy.scrubModel(clean)).toEqual(clean);

    const stars = sidebarRecordPolicy.scrubModel({ ...fixture,
      stars: { spaces: ['one', 'finance'], pages: ['p-style', 'p-archived', 'f-secret'] },
      starredPages: { ...fixture.starredPages, 'p-style': StarredPageVariants.Loading.make({}), 'p-archived': StarredPageVariants.Ready.make({ space: 'one', title: 'Archived guide' }) },
    });

    expect(stars.stars).toEqual({ spaces: ['one'], pages: ['p-style', 'p-archived'] });
    expect(Object.keys(stars.starredPages)).toEqual(['p-style', 'p-archived']);
  });
  it('scrubs mixed-space tree, local page, star and reveal replies with the live context', () => {
    const model = fixtureModel();
    const one = model.tree!.tree[0]!;
    const other = { ...one, id: 'other', space: 'finance', title: 'Private title' };
    const tree = scrub(Message.GotTree({ space: 'one', status: 'ready', tree: { tree: [{ ...one, children: [other] }, other], home: other } }), model);
    expect(tree?._tag === 'GotTree' && tree.tree).toEqual({ tree: [{ ...one, children: [] }] });
    expect(scrub(Message.GotTree({ space: 'finance', status: 'ready', tree: { tree: [other] } }))).toBeNull();
    expect(scrub(Message.GotStars({ stars: model.stars }))).toEqual(Message.GotStars({ stars: { spaces: [], pages: ['p-roadmap'] } }));
    const local = { id: 'local', space: 'one', kind: 'doc' as const, title: 'Draft', parentPath: '', path: 'draft.md', createdAt: '', state: 'pending' as const, attempts: 0 };
    expect(scrub(Message.GotLocalPages({ pages: [local, { ...local, space: 'finance' }] }))).toEqual(Message.GotLocalPages({ pages: [local] }));
    expect(scrub(Message.GotReveal({ reveal: { space: 'finance', pageId: 'other' } }))).toBeNull();
    expect(scrub(Message.LoadedStored({ stored: { ...model.stored!, space: 'finance' } }))).toBeNull();
    expect(scrub(Message.Synced({ context: model.context }))).toEqual(Message.Synced({ context: { ...model.context, memberships: { one: 'editor' } } }));
  });
  it('retains every exposed payload but the form fields, confirmation, cancellation and UI restoration', () => {
    // Brief codex-m2-host.md item 7: the six Confluence form field tags are exposed, and recorded by tag only.
    const formFields = ['EditedConfluenceField', 'PickedAuthKind', 'ToggledConfluenceFlag', 'PickedConfluenceTarget', 'PickedConfluenceSpace', 'PickedConfluencePath'];
    // Brief codex-m5-relay.md item 4: ChoseTheme and ChoseWidth join the exposures (person tags, payload kept).
    expect(Object.keys(sidebarPolicy.exposures)).toHaveLength(32);
    expect(['ChoseTheme', 'ChoseWidth'].every(tag => Object.hasOwn(sidebarPolicy.exposures, tag))).toBe(true);

    for (const tag of Object.keys(sidebarPolicy.exposures)) {
      const message = forged(`{ "_tag": ${JSON.stringify(tag)} }`);

      if (formFields.includes(tag)) expect(scrub(message), tag).toBeNull();
      else expect(scrub(message), tag).toBe(message);
      expect(sidebarRecordPolicy.personTags.has(tag)).toBe(true);
    }

    expect(formFields.every(tag => Object.hasOwn(sidebarPolicy.exposures, tag))).toBe(true);

    for (const message of [Message.SubmittedDialog(), Message.ClosedDialog(), Message.RestoredUi({ space: 'one', patch: { popup: null } })])
      expect(scrub(message)).toBe(message);
  });
  it('retains only open-space row controls and replays their menu state', () => {
    const model = fixtureModel();

    const controls = [Message.RowActionClicked({ id: 'p-style', action: 'more' }), Message.RowContextMenu({ id: 'p-style' }),
      Message.OpenedPage({ space: 'one', id: 'p-style' })];

    for (const message of controls) {
      expect(scrub(message, model)).toBe(message);
      expect(sidebarRecordPolicy.scrubMessage(message)).toBeNull();
      expect(scrub({ ...message, id: 'f-secret' }, model)).toBeNull();
      expect(scrub({ ...message, id: 'unknown' }, model)).toBeNull();
    }

    expect(scrub(Message.OpenedPage({ space: 'finance', id: 'p-style' }), model)).toBeNull();

    for (const message of controls.slice(0, 2)) {
      const log = record(startLog(sidebarRecordPolicy, model), sidebarRecordPolicy, { at: 1, before: model, viaAgent: false, message, effects: [] });
      expect(modelAt(log, (before, kept) => sidebarRecordPolicy.scrubModel(update(before, kept).model), 1)?.popup)
        .toEqual(PopupVariants.RowMore.make({ id: 'p-style', scope: 'tree' }));
    }
  });
  it('denies dialog fields, files, secrets, report content, unknown and unlisted replies', () => {
    for (const message of [Message.ChangedValue({ value: 'private' }), Message.EditedReport({ value: 'private' }),
      Message.AttachedScreenshot({ name: 'private', previewUrl: 'private' }), Message.TypedKey({ filled: true }),
      Message.EditedTokenName({ value: 'private' }), Message.EditedConfluenceField({ field: 'email', value: 'private' }),
      Message.LoadedTokens({ tokens: [] }), Message.PickedUpload({ files: [] }), Message.LoadedCopyTree({ space: 'finance', tree: null }),
      Message.LoadedLayout({ subject: 'user', layout: { secret: 'private' } }), forged('{ "_tag": "Unknown", "secret": "private" }')])
      expect(scrub(message)).toBeNull();
  });
  it('marks only control tags as person actions, including denied typing and drag payloads', () => {
    for (const tag of ['RowContextMenu', 'RowActionClicked', 'SubmittedDialog', 'ClosedDialog', 'EditedReport', 'Dropped', 'ChangedValue'])
      expect(sidebarRecordPolicy.personTags.has(tag)).toBe(true);

    for (const variant of Object.keys(Message)) {
      if (/^(Got|Loaded|Synced|RestoredUi|EffectFinished)|(?:Settled|Failed)$/.test(variant))
        expect(sidebarRecordPolicy.personTags.has(variant), variant).toBe(false);
    }
  });
  it('extracts the UI and supplies empty section state before storage loads', () => {
    const model = fixtureModel();
    expect(sidebarUi(model)).toEqual({ space: 'one', expanded: [], tagsOpen: false, tagsExpanded: [], agentOpen: false, agentExpanded: [], popup: null, layout: model.layout, layoutEditor: false, theme: null, width: null });
    expect(sidebarUi({ ...model, stored: null })).toEqual(sidebarUi(model));
    const read = update(model, Message.SettingsChanged({ theme: 'dark', width: 'wide' })).model;
    expect(sidebarUi(read)).toMatchObject({ theme: 'dark', width: 'wide' });

    for (const message of [Message.ChoseTheme({ theme: 'light' }), Message.ChoseWidth({ width: 'narrow' })]) expect(scrub(message)).toBe(message);
  });
  it('records and replays tree messages without retaining the other space or running commands', () => {
    const model = fixtureModel();

    const log = record(startLog(sidebarRecordPolicy, model), sidebarRecordPolicy, {
      at: 1, before: model, viaAgent: false, message: Message.RowToggled({ id: 'folder:guides' }), effects: [],
    });

    const replayed = modelAt(log, (before, message) => sidebarRecordPolicy.scrubModel(update(before, message).model), 1);
    expect(replayed?.stored?.expanded).toEqual(['folder:guides']);
    expect(JSON.stringify(toRecording(sidebarRecordPolicy, log))).not.toMatch(/finance|salary/);
  });
});

describe('sidebar tour policy and proposal grading', () => {
  it('previews a delete ending in the person confirmation without changing the live model', () => {
    const model = fixtureModel();
    const result = checkPlan(sidebarTourPolicy(), model, deletePlan);
    expect(result.ok && result.plan.steps.at(-1)).toMatchObject({ tool: 'sidebar.SubmittedDialog', effects: ['SidebarDeletePage'] });
    expect(model.dialog).toBeNull();
    expect(checkPlan(sidebarTourPolicy(), model, { ...deletePlan, steps: deletePlan.steps.slice(-1) })).toMatchObject({ ok: false, refusal: { code: 'unavailable' } });

    if (!result.ok) return;
    const pending = { ...model, dialog: DialogsVariants.Delete.make({ id: 'p-onboarding', scope: 'tree', pending: true }) };
    expect(stepAvailable(sidebarTourPolicy(), { ...startTour(result.plan), at: 2 }, pending)).toMatchObject({ code: 'unavailable' });
  });
  it('previews rename typing using draft and advances on the row button equivalent', () => {
    const model = fixtureModel();
    const policy = sidebarTourPolicy();
    const result = checkPlan(policy, model, renamePlan);
    expect(result.ok && result.plan.steps[2]!.type).toBe('Writing guide');
    expect(result.ok && result.plan.steps.at(-1)!.effects).toEqual(['SidebarRenamePage']);

    if (!result.ok) return;
    const after = update(model, Message.RowActionClicked({ id: 'p-style', action: 'more' })).model;
    expect(advance(policy, startTour(result.plan), { origin: 'person', message: Message.RowActionClicked({ id: 'p-style', action: 'more' }), before: model, after }).at).toBe(1);
  });
  it.each([['T5-tour-delete', deletePlan], ['T6-tour-rename', renamePlan]] as const)('records and grades %s proposals without dispatch', (id, input) => {
    const task = TASKS.find(task => task.id === id)!;
    const model = task.start();
    const run = newRun('test', task.prompt, model);
    const result = step(run, model, 'tour.propose', input);
    expect(result.model).toBe(model);
    expect(result.content).toMatchObject({ ok: true });
    expect(run.accepted).toBe(0);
    expect(run.effects).toEqual([]);
    expect(run.proposals).toHaveLength(1);
    expect(Object.values(task.check(run))).not.toContain(false);
    const dispatched = step(run, model, 'sidebar.OpenedPopup', { popup: PopupVariants.RowMore.make({ id: 'p-style', scope: 'tree' }) });
    run.final = dispatched.model;
    expect(Object.values(task.check(run))).toContain(false);
  });
  it('records refused proposals and returns their failing step', () => {
    const model = fixtureModel();
    const run = newRun('test', 'How?', model);
    expect(step(run, model, 'tour.propose', { question: 'How?', steps: [{ tool: 'sidebar.Synced', say: 'Forge context.' }] }).content)
      .toMatchObject({ ok: false, at: 0, code: 'hidden' });
    expect(run.proposals).toHaveLength(1);
    expect(run.proposals[0]!.result.ok).toBe(false);
  });
});
