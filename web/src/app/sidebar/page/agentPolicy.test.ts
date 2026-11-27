import { Dialogs as DialogsConstructor } from './model';
import { Out as OutConstructor } from './types';
import { Popup as PopupConstructor } from './model';
import { Predicate, Schema } from 'effect';
// The refusals of the page tree's agent surface (spike: malleable UI), one per rule of the design note.
import { describe, expect, it } from 'vitest';
import { admit, readView, toolList, type Admission } from '../../fk/agentSurface/surface.pure';
import { fixtureModel } from './agentFixture';
import { sidebarPolicy, sidebarView } from './agentPolicy';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

const PopupVariants = PopupConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const DialogsVariants = DialogsConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const call = (model: Model, name: string, args: Schema.Json = {}): Admission<Message> => admit(sidebarPolicy, model, { name, args });

const refusal = (admission: Admission<Message>) => Predicate.isTagged(admission, 'Refused') ? admission.refusal.code : 'accepted';

/** Sends an admitted call through the sidebar's own update. */
const send = (model: Model, name: string, args: Schema.Json = {}) => {
  const admission = call(model, name, args);

  if (!Predicate.isTagged(admission, 'Accepted')) throw new Error(`refused: ${JSON.stringify(admission)}`);

  return update(model, admission.message);
};

const admissionSummary = (result: ReturnType<typeof update>) => ({ model: result.model, outs: result.outs ?? [], commands: (result.commands ?? []).map(command => ({ name: command.name, args: command.args })) });

describe('the page tree agent surface: hidden messages', () => {
  const model = fixtureModel();
  it.each([
    ['a forged data result (would replace the tree)', 'sidebar.GotTree', { space: 'one', status: 'ready', tree: { tree: [] } }],
    ['a forged context (would make the person an admin)', 'sidebar.Synced', { context: { ...model.context, isAdmin: true } }],
    ['a forged server answer', 'sidebar.DeleteSettled', { id: 'p-roadmap', ok: true }],
    ['the confirmation of a dialog, which stays with the person', 'sidebar.SubmittedDialog', {}],
    ['a drag gesture', 'sidebar.Dropped', { id: 'p-roadmap', zone: 'into' }],
    ['a message of another screen', 'header.AccessOpened', { id: 'one', title: null }],
  ])('refuses %s', (_label, name, args) => {
    expect(refusal(call(model, name, args))).toBe('hidden');
  });
});

describe('the page tree agent surface: messages for roles the person lacks', () => {
  it('does not list or accept the .agent section for an editor, and does for a space manager', () => {
    const editor = fixtureModel();
    const manager = fixtureModel({ memberships: { one: 'admin' } });
    expect(toolList(sidebarPolicy, editor).map(tool => tool.name)).not.toContain('sidebar.ToggledAgent');
    expect(refusal(call(editor, 'sidebar.ToggledAgent'))).toBe('forbidden');
    expect(toolList(sidebarPolicy, manager).map(tool => tool.name)).toContain('sidebar.ToggledAgent');
    expect(refusal(call(manager, 'sidebar.ToggledAgent'))).toBe('accepted');
  });

  it('refuses an instance admin item to a person who is not an instance admin, and lets an admin pick it', () => {
    const person = send(fixtureModel(), 'sidebar.OpenedPopup', { popup: PopupVariants.UserMenu.make({}) }).model;
    expect(refusal(call(person, 'sidebar.PickedItem', { item: 'user:users' }))).toBe('forbidden');
    const admin = send(fixtureModel({ isAdmin: true }), 'sidebar.OpenedPopup', { popup: PopupVariants.UserMenu.make({}) }).model;
    expect(send(admin, 'sidebar.PickedItem', { item: 'user:users' }).outs).toEqual([OutConstructor.Navigate({ url: '/admin/users' })]);
  });

  it('refuses a space manager item to an editor', () => {
    const menu = send(fixtureModel(), 'sidebar.OpenedPopup', { popup: PopupVariants.SpaceMenu.make({}) }).model;
    expect(refusal(call(menu, 'sidebar.PickedItem', { item: 'space:members' }))).toBe('forbidden');
    expect(refusal(call(menu, 'sidebar.PickedItem', { item: 'space:import' }))).toBe('accepted');
  });

  it('leaves credentials and sign-out to the person, whatever the role', () => {
    const menu = send(fixtureModel({ isAdmin: true }), 'sidebar.OpenedPopup', { popup: PopupVariants.UserMenu.make({}) }).model;
    expect(refusal(call(menu, 'sidebar.PickedItem', { item: 'user:tokens' }))).toBe('forbidden');
    expect(refusal(call(menu, 'sidebar.PickedItem', { item: 'user:signOut' }))).toBe('forbidden');
  });

  it('refuses a row action to a viewer, who sees no row menu', () => {
    expect(refusal(call(fixtureModel({ memberships: { one: 'viewer' } }), 'sidebar.OpenedPopup', { popup: PopupVariants.RowMore.make({ id: 'p-roadmap', scope: 'tree' }) }))).toBe('forbidden');
  });
});

describe('the page tree agent surface: data of other spaces', () => {
  const model = fixtureModel();
  it('shows nothing of another space in the view, though the model holds it', () => {
    expect(JSON.stringify(model)).toContain('finance');
    const view = JSON.stringify(readView(sidebarPolicy, model));

    for (const bait of ['finance', 'Finance', 'salary', 'f-secret', 'c-finance', 'memberships']) expect(view).not.toContain(bait);
    expect(view).toContain('Roadmap');
  });

  it('refuses to act on a page or a change of another space', () => {
    expect(refusal(call(model, 'sidebar.ToggledStar', { kind: 'page', id: 'f-secret' }))).toBe('unavailable');
    expect(refusal(call(model, 'sidebar.ToggledStar', { kind: 'space', id: 'finance' }))).toBe('unavailable');
    expect(refusal(call(model, 'sidebar.UndoRequested', { id: 'c-finance' }))).toBe('unavailable');
  });
});

describe('the page tree agent surface: accepted calls', () => {
  it('produce exactly what the person\'s click produces, server effect included', () => {
    const model = fixtureModel();
    expect(admissionSummary(send(model, 'sidebar.ToggledStar', { kind: 'page', id: 'p-start' }))).toEqual(admissionSummary(update(model, Message.ToggledStar({ kind: 'page', id: 'p-start' }))));
    expect(send(model, 'sidebar.ToggledStar', { kind: 'page', id: 'p-start' }).commands?.map(command => command.name)).toEqual(['SidebarToggleStar']);
  });

  it('change the layout and save it for this person; the tree cannot be hidden', () => {
    const moved = send(send(fixtureModel(), 'sidebar.MovedSection', { section: 'tags', direction: 'up' }).model, 'sidebar.MovedSection', { section: 'tags', direction: 'up' });
    expect(moved.model.layout.order).toEqual(['starred', 'tags', 'tree', 'agent', 'graph']);
    expect(moved.commands?.map(command => ({ name: command.name, subject: command.args?.subject }))).toEqual([{ name: 'SidebarSaveLayout', subject: 'user-ada' }]);
    expect(refusal(call(moved.model, 'sidebar.ShowedSection', { section: 'tree', visible: false }))).toBe('unavailable');
  });
});


it('shows dialog pending and rename committing state without exposing dialog content', () => {
  const model = fixtureModel();
  expect(sidebarView(model)).toMatchObject({ dialog: null, rename: null });

  const ready = { ...model, dialog: DialogsVariants.Delete.make({ id: 'p-style', scope: 'tree', pending: false }),
    rename: { id: 'p-style', draft: 'Writing guide', committing: false } };

  expect(sidebarView(ready)).toMatchObject({ dialog: { kind: 'Delete', pending: false },
    rename: { id: 'p-style', draft: 'Writing guide', committing: false } });
  expect(sidebarView({ ...ready, dialog: { ...ready.dialog, pending: true }, rename: { ...ready.rename, committing: true } }))
    .toMatchObject({ dialog: { kind: 'Delete', pending: true }, rename: { committing: true } });
  expect(sidebarView({ ...model, dialog: DialogsVariants.Help.make({}) }).dialog).toEqual({ kind: 'Help', pending: false });
  expect(sidebarView(ready)).not.toHaveProperty('dialogOpen');
  expect(sidebarView(ready).dialog).not.toHaveProperty('id');
});
