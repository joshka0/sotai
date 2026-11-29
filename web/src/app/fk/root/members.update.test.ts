// The root's side of Members (FD-95 in docs/foldkit/shell-parity-failures-5.md): the sidebar asks, the header opens its access dialog.
// jsdom is needed because the root update reads the page's location.
// @vitest-environment jsdom
import { beforeAll, describe, expect, test } from 'vitest';
import i18next from 'i18next';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { authenticatedAuth, rootAt } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const session = { branch: 1, reporter: 1, subject: 'owner', isAdmin: false };

/** A signed-in root in the space `demo`, after the first update that starts the sidebar and the header. */
const started = (): Model => update({ ...rootAt('/s/demo'), auth: authenticatedAuth(), routeLifetime: 2, session }, Message.EffectFinished()).model;

const sidebarEvent = (model: Model, message: typeof SidebarMessage.Type) => Message.Sidebar({ generation: 1, lifetime: model.shell.lifetime, message });

describe('Members', () => {
  test('FD-95 opens through the header as the access dialog of the space, and leaves the sidebar without a dialog', () => {
    const model = started();
    expect(model.header?.model.actions.access.open).toBe(false);
    const after = update(model, sidebarEvent(model, SidebarMessage.PickedItem({ item: 'space:members' }))).model;
    expect(after.header?.model.actions.access).toMatchObject({ open: true, id: 'demo' });
    expect(after.header?.model.dialog.isOpen).toBe(true);
    expect(after.sidebar?.model.dialog).toBeNull();
    expect(after.sidebar?.model.dialogModel.isOpen).toBe(false);
  });

  test('FD-95 an answer of the sidebar of a session that ended opens nothing', () => {
    const model = started();
    const late = update(model, Message.Sidebar({ generation: 9, lifetime: model.shell.lifetime, message: SidebarMessage.PickedItem({ item: 'space:members' }) })).model;
    expect(late.header?.model.actions.access.open).toBe(false);
  });
});
