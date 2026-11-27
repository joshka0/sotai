// The root's side of the native quick switcher (SW-29, SW-32, SW-33 in docs/foldkit/switcher-failures.md): opening it through
// the shell, closing it on navigation and on a session end, ignoring a stale answer, and the hand-off to a native sidebar dialog (FD-04).
// jsdom is needed because the root update reads the page's location.
// @vitest-environment jsdom
import { beforeAll, describe, expect, test } from 'vitest';
import i18next from 'i18next';
import * as Palette from '../kit/command';
import { Message as ShellMessage } from '../shell/model';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { Message as SwitcherMessage } from '../../switcher/page/message';
import { Message } from './message';
import type { Model } from './model';
import { CycleTheme } from './commands';
import { update } from './update';
import { authenticated, authenticatedAuth, locationAt, rootAt, withdrawReporter } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const session = { branch: 1, reporter: 1, subject: 'owner', isAdmin: false };

const inSpace = (): Model => ({ ...rootAt('/s/demo'), auth: authenticatedAuth(), routeLifetime: 2, session });

const shellEvent = (model: Model, message: typeof ShellMessage.Type) => Message.Bridge({ event: { _tag: 'Shell', generation: 1, routeLifetime: model.routeLifetime, message } });

const pick = (id: string) => SwitcherMessage.GotPalette({ message: Palette.Message.PickedItem({ id }) });

const opened = (model = inSpace()) => update(model, shellEvent(model, ShellMessage.OpenSearch({ query: 'tag:runbook' }))).model;

describe('opening', () => {
  test('SW-01 opening through the shell makes a switcher with the given query for the signed-in user', () => {
    const model = opened();
    expect(model.shell.searchOpen).toBe(true);
    expect(model.switcher).toMatchObject({ lifetime: 1, model: { subject: 'owner', space: 'demo', query: 'tag:runbook' } });
  });

  test('SW-01 nothing opens without a signed-in session', () => {
    const model = rootAt('/s/demo');
    expect(update(model, shellEvent(model, ShellMessage.OpenSearch({ query: '' }))).model.switcher).toBeNull();
  });
});

describe('closing', () => {
  test('SW-29 navigation to another page closes the switcher', () => {
    const model = opened();
    const next = update(model, Message.LocationChanged({ location: locationAt('/s/demo/p/other') })).model;
    expect(next.shell.searchOpen).toBe(false);
  });

  test('SW-29 a session end closes the switcher and ignores its late messages', () => {
    const model = opened();
    const ended = update(model, withdrawReporter(1)).model;
    expect(ended.shell.searchOpen).toBe(false);
    const late = update(ended, Message.Switcher({ lifetime: 1, message: SwitcherMessage.LoadedSaved({ saved: [{ id: 'x', name: 'Late', query: 'late', space: null }] }) })).model;
    expect(late.switcher).toEqual(ended.switcher);
  });

  test('SW-29 an answer for an earlier switcher never changes a later one', () => {
    const first = opened();
    const closed = update(first, Message.Switcher({ lifetime: 1, message: pick('action:help') })).model;
    const second = update(closed, shellEvent(closed, ShellMessage.OpenSearch({ query: '' }))).model;
    expect(second.switcher?.lifetime).toBe(2);
    const late = update(second, Message.Switcher({ lifetime: 1, message: SwitcherMessage.LoadedSaved({ saved: [{ id: 'x', name: 'Late', query: 'late', space: null }] }) })).model;
    expect(late.switcher).toBe(second.switcher);
  });

  test('SW-29 a switcher of a former user takes no message once another user signed in', () => {
    const model = opened();
    const other = update(update(model, withdrawReporter(1)).model, authenticated({ sequence: 2, subject: 'someone-else' })).model;
    const late = update(other, Message.Switcher({ lifetime: 1, message: SwitcherMessage.LoadedSaved({ saved: [{ id: 'x', name: 'Casey only', query: 'private', space: null }] }) })).model;
    expect(late.switcher?.model.saved ?? []).toEqual([]);
    expect(other.shell.searchOpen).toBe(false);
  });
});

const dialogOf = (model: Model) => model.sidebar?.model.dialog ?? null;

const sidebarEvent = (model: Model, message: typeof SidebarMessage.Type) => Message.Sidebar({ generation: 1, lifetime: model.shell.lifetime, message });

describe('the hand-off to a native sidebar dialog', () => {
  test.each([
    ['Help', 'action:help', { _tag: 'Help' }],
    ['New base', 'action:new-base', { _tag: 'NewBase', dir: '' }],
    ['New task board', 'action:new-task-board', { _tag: 'CreatePage', kind: 'taskboard', name: 'Task board' }],
  ] as const)('SW-32 %s closes the switcher in the same update and opens exactly one sidebar dialog', (_name, id, dialog) => {
    const model = opened();
    expect(dialogOf(model)).toBeNull();
    const after = update(model, Message.Switcher({ lifetime: 1, message: pick(id) })).model;
    expect(after.shell.searchOpen).toBe(false);
    expect(dialogOf(after)).toMatchObject(dialog);
    expect(after.sidebar?.model.dialogModel.isOpen).toBe(true);
  });

  test('SW-32 Save as base carries the query into its dialog', () => {
    const phase = inSpace().auth.phase;

    if (phase._tag !== 'Authenticated') throw new Error('the fixture is signed in');
    const editor: Model = { ...inSpace(), auth: { ...inSpace().auth, phase: { ...phase, state: { ...phase.state, memberships: { demo: 'editor' } } } } };
    const after = update(opened(editor), Message.Switcher({ lifetime: 1, message: pick('save-base') })).model;
    expect([after.shell.searchOpen, dialogOf(after)]).toEqual([false, expect.objectContaining({ _tag: 'SaveBase', query: 'tag:runbook' })]);
  });

  test('SW-33 a dialog opens once and closing it does not reopen the switcher', () => {
    const handedOff = update(opened(), Message.Switcher({ lifetime: 1, message: pick('action:help') })).model;
    const version = handedOff.shell.searchVersion;
    const closed = update(handedOff, sidebarEvent(handedOff, SidebarMessage.ClosedDialog())).model;
    expect(dialogOf(closed)).toBeNull();
    expect(closed.shell.searchOpen).toBe(false);
    expect(closed.shell.searchVersion).toBe(version);
  });
});

describe('the theme action', () => {
  test('SW-28 the theme action runs one theme command and closes the switcher', () => {
    const after = update(opened(), Message.Switcher({ lifetime: 1, message: pick('action:cycle-theme') }));
    expect(after.model.shell.searchOpen).toBe(false);
    expect(after.commands?.filter(command => command.name === CycleTheme.name)).toHaveLength(1);
  });
});
