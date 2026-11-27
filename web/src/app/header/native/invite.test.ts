// @vitest-environment jsdom
// FD-94 (docs/foldkit/shell-parity-failures-5.md): the invite panel of the access dialog.
import * as Dialog from '@foldkit/ui/dialog';
import { expect as sceneExpect, given, Mount, role, scene, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { invitesApi } from '../../invites/api';
import { runCommand, text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { h, only, run, start } from './actions.steps';
import { headerDialogsView } from './dialogsView';
import { CreateInvite } from './inviteCommand';
import { clearInviteLink, heldInviteLink } from './inviteLink';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); clearInviteLink(); });

const slot = () => h.span([], []);

const sceneOf = { update, view: (model: Model, b: typeof h) => headerDialogsView(model, { locale: 'en', slot }, b) };

const dialogMount = Mount.resolveAll([Dialog.AcquireResources({ id: 'header-dialog-1', focusSelector: '[autofocus]' }), Dialog.Message.SucceededAcquireResources()]);

const NODE = { id: 'one', type: 'space', role: 'manager', can: { manage: true }, space: { id: 'one', name: 'Demo Wiki', people: 12, editors: 4 } } as never;

const invite = (id: string, email: string, node: string) => ({ id, email, isAdmin: false, expiresAt: '2026-12-01T09:00:00.000Z', acceptedAt: null, grants: [{ node, role: 'viewer' }] });

const URL_OF_INVITE = 'https://wiki.example.com/invite/Zk4pQ7vLm2';

/** The access dialog of the space "one", opened by an admin, with the invite panel and its list read. */
const panel = (...more: Parameters<typeof run>[1][]) => run(start({ viewer: { subject: 'user-ivan', isAdmin: true } }),
  Message.AccessOpened({ id: 'one', title: null }), Message.GotNode({ id: 'one', status: 'ready', node: NODE }), Message.GotGrants({ id: 'one', status: 'ready', grants: [] }),
  Message.AccessQuery({ value: 'new.hire@example.com' }), Message.AccessSubmitted(),
  Message.InvitesLoaded({ ok: true, rows: [invite('i-1', 'ana@example.com', 'one'), invite('i-2', 'other@example.com', 'two')] }), ...more);

describe('FD-94 the list', () => {
  it('lists the invitations of this space only', () => {
    scene(sceneOf, given(panel().model), dialogMount, sceneExpect(selector('dialog')).toContainText('ana@example.com'), sceneExpect(selector('dialog')).not.toContainText('other@example.com'));
  });

  it('a list that cannot be read says that invitations are not live', () => {
    const failed = run(panel().model, Message.InvitesLoaded({ ok: false, rows: [] })).model;
    scene(sceneOf, given(failed), dialogMount, sceneExpect(selector('dialog')).toContainText(text('invites.notLive')));
  });
});

describe('FD-94 Create link', () => {
  const form = (email: string, days: string) => panel(Message.InviteFormOpened(), Message.InviteEmail({ value: email }), Message.InviteDays({ value: days }));
  const submits = (email: string, days: string) => only(run(form(email, days).model, Message.InviteSubmitted()).commands, 'HeaderCreateInvite');

  it.each([['an empty email', '', '7'], ['no days', 'new.hire@example.com', ''], ['0 days', 'new.hire@example.com', '0'], ['91 days', 'new.hire@example.com', '91'], ['days that are not whole', 'new.hire@example.com', '7.5'], ['days that are not a number', 'new.hire@example.com', 'a week']])('is off for %s', (_label, email, days) => {
    expect(submits(email, days)).toEqual([]);
    scene(sceneOf, given(form(email, days).model), dialogMount, sceneExpect(role('button', { name: new RegExp(`^${text('invites.createLink')}$`) })).toBeDisabled());
  });

  it.each(['1', '7', '90'])('is on for an email and %s days', days => {
    expect(submits('new.hire@example.com', days).map(command => command.args)).toEqual([expect.objectContaining({ space: 'one', role: 'viewer', email: 'new.hire@example.com', days: Number(days) })]);
  });

  it('a second press while it runs sends nothing', () => {
    const running = run(form('new.hire@example.com', '7').model, Message.InviteSubmitted());
    expect(only(run(running.model, Message.InviteSubmitted()).commands, 'HeaderCreateInvite')).toEqual([]);
  });

  it('a refused create shows its text inline and keeps the form', async () => {
    vi.spyOn(invitesApi, 'createInvite').mockRejectedValue(new Error('An invitation for this address exists'));
    const failure = text('invites.createFailed');
    const running = run(form('new.hire@example.com', '7').model, Message.InviteSubmitted());
    const { message, toasts } = await runCommand(only(running.commands, 'HeaderCreateInvite')[0]!);
    expect(toasts.map(toast => toast.text)).toEqual([failure]);
    const failed = run(running.model, message).model.actions.access.invite;
    expect(failed).toMatchObject({ busy: false, creating: true, formError: failure, email: 'new.hire@example.com' });
    expect(heldInviteLink()).toBeNull();
  });

  it('expires the invitation the given number of days from now, and copies the link', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-04T09:00:00.000Z'));
    vi.spyOn(invitesApi, 'createInvite').mockResolvedValue({ url: URL_OF_INVITE } as never);
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await runCommand(CreateInvite({ space: 'one', role: 'viewer', email: 'new.hire@example.com', days: 7, locale: 'en' }));
    expect(invitesApi.createInvite).toHaveBeenCalledWith({ grants: [{ node: 'one', role: 'viewer' }], isAdmin: false, email: 'new.hire@example.com', expiresAt: '2026-11-11T09:00:00.000Z' });
    expect(writeText).toHaveBeenCalledWith(URL_OF_INVITE);
  });
});

describe('FD-94 the link', () => {
  const made = async () => {
    vi.spyOn(invitesApi, 'createInvite').mockResolvedValue({ url: URL_OF_INVITE } as never);
    vi.spyOn(invitesApi, 'listInvites').mockResolvedValue({ invites: [] } as never);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => {}) } });
    const running = run(panel(Message.InviteFormOpened(), Message.InviteEmail({ value: 'new.hire@example.com' })).model, Message.InviteSubmitted());
    const { message } = await runCommand(only(running.commands, 'HeaderCreateInvite')[0]!);

    return run(running.model, message).model;
  };

  it('shows once while the reveal is open', async () => {
    const model = await made();
    expect(model.actions.access.invite?.reveal).toBe(true);
    scene(sceneOf, given(model), dialogMount, sceneExpect(selector('a[href]')).toHaveAttr('href', URL_OF_INVITE));
  });

  it('is cleared on dismiss and on close', async () => {
    const model = await made();
    expect(heldInviteLink()).toBe(URL_OF_INVITE);
    const dismissed = run(model, Message.InviteDismissed());
    await runCommand(only(dismissed.commands, 'HeaderClearInviteLink')[0]!);
    expect(heldInviteLink()).toBeNull();
    scene(sceneOf, given(dismissed.model), dialogMount, sceneExpect(selector(`a[href="${URL_OF_INVITE}"]`)).not.toExist());
    const closed = run(await made(), Message.GotDialog({ message: Dialog.Message.RequestedClose() }));
    expect(only(closed.commands, 'HeaderClearInviteLink')).toHaveLength(1);
    await runCommand(only(closed.commands, 'HeaderClearInviteLink')[0]!);
    expect(heldInviteLink()).toBeNull();
  });
});
