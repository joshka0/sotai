// @vitest-environment jsdom
// FD-90 to FD-93 (docs/foldkit/shell-parity-failures-5.md): the access dialog of a page.
import * as Dialog from '@foldkit/ui/dialog';
import { all, expect as sceneExpect, expectAll, expectHandled, expectIgnored, given, keydown, Mount, role, scene, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { authorization } from '../../authorization';
import { runCommand, text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { QueryClient } from '@tanstack/react-query';
import { Effect, Fiber, Stream } from 'effect';
import { accessStream } from './observers';
import { h, labels, only, run, start, target } from './actions.steps';
import { desktopActionsView } from './actionsView';
import { headerDialogsView } from './dialogsView';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); });

const slot = () => h.span([], []);

const sceneOf = { update, view: (model: Model, b: typeof h) => headerDialogsView(model, { locale: 'en', slot }, b) };

const dialogMount = Mount.resolveAll([Dialog.AcquireResources({ id: 'header-dialog-1', focusSelector: '[autofocus]' }), Dialog.Message.SucceededAcquireResources()]);

const NODE = { id: 'page-runbook', type: 'page', role: 'manager', can: { manage: true }, restricted: false, space: { id: 'one', name: 'Demo Wiki', people: 12, editors: 4 } } as const;

const grant = (subject: string, value = 1) => ({ relation: { $: 'GrantUser' }, object: 'page-runbook', subject, value });

const people = Array.from({ length: 12 }, (_, index) => ({ id: `u-${String(index + 1).padStart(2, '0')}`, name: `Ana Petrenko ${String(index + 1).padStart(2, '0')}`, email: `ana${index + 1}@example.com` }));

const ME = { id: 'user-ivan', name: 'Ivan Kovalenko', email: 'ivan@example.com' };

type Seed = { node?: object | null; grants?: object[] | null; admin?: boolean; users?: typeof people | null; nodeStatus?: 'loading' | 'error' | 'ready'; grantStatus?: 'loading' | 'error' | 'ready' };

/** An open access dialog with what the three reads answered. */
const dialog = ({ node = NODE, grants = [grant('user-ivan', 4)], admin = false, users = null, nodeStatus = 'ready', grantStatus = 'ready' }: Seed = {}, ...more: Parameters<typeof run>[1][]) =>
  run(start({ viewer: { subject: 'user-ivan', isAdmin: admin } }), Message.AccessOpened({ id: 'page-runbook', title: 'Deploy runbook' }),
    ...(nodeStatus === 'loading' ? [] : [Message.GotNode({ id: 'page-runbook', status: nodeStatus, node: node as never })]),
    ...(grantStatus === 'loading' ? [] : [Message.GotGrants({ id: 'page-runbook', status: grantStatus, grants: grants as never })]),
    ...(users ? [Message.GotUsers({ users: [ME, ...users] })] : []), ...more).model;

const box = role('combobox', { name: 'Add people' });

const PEOPLE_LIST = 'header-access-people-page-runbook';

describe('FD-90 the button and the dialog', () => {
  it('the button label follows what the node says about the page', () => {
    const labelsFor = (restricted: boolean | null) => labels(desktopActionsView(run(start(), Message.GotPageNode({ pageId: 'page-runbook', restricted })).model, { locale: 'en', slot }, h)).filter(label => label.startsWith('Page access'));
    expect(labelsFor(null)).toEqual(['Page access']);
    expect(labelsFor(false)).toEqual(['Page access: Space members']);
    expect(labelsFor(true)).toEqual(['Page access: Restricted']);
  });

  it('the answer for another page does not change the label', () => {
    const model = run(start(), Message.GotPageNode({ pageId: 'page-other', restricted: true })).model;
    expect(model.actions.access.restricted).toBeNull();
  });

  it('the dialog says that it loads, and shows an alert when the node is not available', () => {
    scene(sceneOf, given(dialog({ nodeStatus: 'loading' })), dialogMount, sceneExpect(selector('dialog')).toContainText('Loading…'));
    scene(sceneOf, given(dialog({ node: null, nodeStatus: 'error', grantStatus: 'error', grants: null })), dialogMount, sceneExpect(role('alert')).toContainText('This page is not available to you.'));
  });

  it('a person who cannot manage sees the hint line and no form', () => {
    const viewer = dialog({ node: { ...NODE, can: { manage: false } }, grantStatus: 'error', grants: null });
    scene(sceneOf, given(viewer), dialogMount, sceneExpect(selector('dialog')).toContainText('A manager or an admin sees who has access.'), sceneExpect(box).not.toExist());
  });
});

describe('FD-91 the people search', () => {
  it('only an admin can search; another manager types an exact email (ADR 0038)', () => {
    scene(sceneOf, given(dialog({ admin: false })), dialogMount, sceneExpect(box).not.toExist(), sceneExpect(role('textbox', { name: 'Email address' })).toBeEnabled());
    scene(sceneOf, given(dialog({ admin: true })), dialogMount, sceneExpect(box).toBeEnabled());
    const sent = only(run(dialog({ admin: false }, Message.AccessQuery({ value: ' guest@example.com ' })), Message.AccessSubmitted()).commands, 'HeaderChangeAccess');
    expect(sent.map(command => command.args)).toEqual([{ id: 'page-runbook', change: { _tag: 'EmailGrant', email: 'guest@example.com', role: 'viewer' } }]);
    expect(only(run(dialog({ admin: false }), Message.AccessSubmitted()).commands, 'HeaderChangeAccess')).toEqual([]);
  });

  it('lists at most eight people, and leaves out people who have a role', () => {
    const model = dialog({ admin: true, users: people, grants: [grant('user-ivan', 4), grant('u-01')] }, Message.AccessQuery({ value: 'ana' }));
    scene(sceneOf, given(model), dialogMount, expectAll(all.selector('[role="listbox"] [role="option"]')).toHaveCount(8), sceneExpect(role('option', { name: /Ana Petrenko 01/ })).not.toExist(), sceneExpect(role('option', { name: /Ana Petrenko 09/ })).toExist());
  });
});

describe('FD-92 the keys of the search', () => {
  const searching = () => dialog({ admin: true, users: people }, Message.AccessQuery({ value: 'ana' }));
  const option = (index: number) => `${PEOPLE_LIST}-${index}`;

  it('the arrow keys, Home and End move the active match, which is a real option', () => {
    scene(sceneOf, given(searching()), dialogMount,
      sceneExpect(box).not.toHaveAttr('aria-activedescendant'),
      keydown(box, 'ArrowDown'), expectHandled(), sceneExpect(box).toHaveAttr('aria-activedescendant', option(0)),
      keydown(box, 'ArrowDown'), sceneExpect(box).toHaveAttr('aria-activedescendant', option(1)),
      keydown(box, 'End'), sceneExpect(box).toHaveAttr('aria-activedescendant', option(7)),
      keydown(box, 'ArrowDown'), sceneExpect(box).toHaveAttr('aria-activedescendant', option(0)),
      keydown(box, 'ArrowUp'), sceneExpect(box).toHaveAttr('aria-activedescendant', option(7)),
      keydown(box, 'Home'), sceneExpect(box).toHaveAttr('aria-activedescendant', option(0)),
      sceneExpect(selector(`#${option(0)}`)).toHaveAttr('role', 'option'));
  });

  it('Enter picks the active match and closes the list', () => {
    scene(sceneOf, given(searching()), dialogMount,
      keydown(box, 'ArrowDown'), keydown(box, 'ArrowDown'), keydown(box, 'Enter'), expectHandled(),
      sceneExpect(box).toHaveValue('Ana Petrenko 02'), sceneExpect(selector('[role="listbox"]')).not.toExist());
  });

  it('Escape closes the list first, and the next Escape is left for the dialog', () => {
    scene(sceneOf, given(searching()), dialogMount,
      keydown(box, 'Escape'), expectHandled(), sceneExpect(selector('[role="listbox"]')).not.toExist(),
      keydown(box, 'Escape'), expectIgnored());
  });
});

describe('FD-93 the list and the changes', () => {
  const grants = [grant('user-ivan', 4), ...people.slice(0, 7).map(person => grant(person.id, 3))];

  it('an email that nobody has opens the invite panel in the same dialog, for an admin only', () => {
    const typed = (admin: boolean) => run(dialog({ admin, users: people }, Message.AccessQuery({ value: 'nobody@example.com' })), Message.AccessSubmitted());
    const admin = typed(true);
    expect(admin.model.actions.access.invite).not.toBeNull();
    expect(only(admin.commands, 'HeaderLoadInvites')).toHaveLength(1);
    expect(typed(false).model.actions.access.invite).toBeNull();
  });

  it('shows five rows and Show N more for the rest', () => {
    const model = dialog({ node: { ...NODE, restricted: true }, admin: true, users: people, grants });
    const items = () => expectAll(all.selector('section[aria-label="People with access"] li'));
    scene(sceneOf, given(model), dialogMount, items().toHaveCount(6), sceneExpect(role('button', { name: 'Show 3 more' })).toExist());
    scene(sceneOf, given(run(model, Message.AccessShowAll()).model), dialogMount, items().toHaveCount(8), sceneExpect(role('button', { name: /Show \d+ more/ })).not.toExist());
  });

  it('a manager changes the role on every row but their own', () => {
    const model = dialog({ admin: true, users: people, grants: [grant('user-ivan', 4), grant('u-01', 1), grant('u-02', 3)] });
    scene(sceneOf, given(model), dialogMount, expectAll(all.role('combobox', { name: /^Change role:/ })).toHaveCount(2),
      sceneExpect(role('combobox', { name: 'Change role: Ana Petrenko 01' })).toExist(), sceneExpect(role('combobox', { name: /Ivan Kovalenko/ })).not.toExist());
  });

  it.each([
    ['a role change', 'grant', Message.AccessRoleChanged({ kind: 'user', subject: 'u-01', role: 'editor' })],
    ['a removal', 'revoke', Message.AccessRemoved({ kind: 'user', subject: 'u-01' })],
    ['a restriction', 'restrict', Message.AccessRestricted({ restricted: true })],
  ] as const)('%s that the server refuses shows its words in an alert', async (_label, method, message) => {
    vi.spyOn(authorization, method).mockRejectedValue(new Error('Cannot remove the last manager of this page'));
    const changing = run(dialog({ admin: true, users: people, grants: [grant('user-ivan', 4), grant('u-01', 1)] }), message);
    expect(only(changing.commands, 'HeaderChangeAccess')).toHaveLength(1);
    const { message: answer } = await runCommand(only(changing.commands, 'HeaderChangeAccess')[0]!);
    const failed = run(changing.model, answer).model;
    expect(failed.actions.access).toMatchObject({ busy: false, error: 'Cannot remove the last manager of this page' });
    scene(sceneOf, given(failed), dialogMount, sceneExpect(role('alert')).toContainText('Cannot remove the last manager of this page'));
  });
});

describe('B11 a manager who is not an instance admin', () => {
  it('sees the names the grants answer gives, not raw user ids', () => {
    const guest = 'b9d0c4e2-1f3a-4c5b-8d6e-7f8091a2b3c4';

    const named = dialog({ admin: false, grants: [grant('user-ivan', 4), grant(guest, 2)] },
      Message.GotGrantPeople({ id: 'page-runbook', people: [{ id: 'user-ivan', name: ME.name }, { id: guest, name: 'Mira Okafor' }] }));

    scene(sceneOf, given(named), dialogMount,
      sceneExpect(selector('dialog')).toContainText('Mira Okafor'), sceneExpect(selector('dialog')).not.toContainText(guest));
    const other = dialog({ admin: false, grants: [grant(guest, 2)] }, Message.GotGrantPeople({ id: 'page-other', people: [{ id: guest, name: 'Mira Okafor' }] }));
    expect(other.actions.access.people).toEqual([]);
  });
});

describe('ADR 0042 the email sharing hint (H26, H27)', () => {
  const HINT = 'Sharing by email is unavailable';
  const health = (emailSharing: boolean | null) => Message.GotIntegrationHealth({ emailSharing });

  it('shows an instance admin the hint while the check fails, and nothing when it is ok or unknown', () => {
    scene(sceneOf, given(dialog({ admin: true }, health(false))), dialogMount, sceneExpect(role('status')).toContainText(text('integrationHealth.emailSharingHint')));

    for (const state of [true, null]) scene(sceneOf, given(dialog({ admin: true }, health(state))), dialogMount, sceneExpect(selector('dialog')).not.toContainText(HINT));
  });

  it('a person who is not an instance admin keeps no state and sees no hint, and never reads the admin route', async () => {
    const model = dialog({}, health(false));
    expect(model.actions.access.emailSharing).toBeNull();
    scene(sceneOf, given(model), dialogMount, sceneExpect(selector('dialog')).not.toContainText(HINT));

    const reads = async (isAdmin: boolean) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 404 }));
      const fiber = Effect.runFork(Stream.runDrain(accessStream(client, { id: 'page-runbook', isAdmin })));
      await new Promise(resolve => setTimeout(resolve, 0));
      await Effect.runPromise(Fiber.interrupt(fiber));

      return client.getQueryCache().find({ queryKey: ['integration-health'] }) !== undefined;
    };

    expect(await reads(false)).toBe(false);
    expect(await reads(true)).toBe(true);
  });
});
