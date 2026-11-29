// @vitest-environment jsdom
// Regression (Bend spec review, Q11): undoing the agent empties the shared redo order, and must empty every screen's
// redo stack with it, or a screen keeps a redo entry that no Cmd-Shift-Z can reach. Failed before the fix.
import { expect, it } from 'vitest';
import { agentUndo, type Appliers } from './agentHost';
import { hostOf, observeScreen, SCREENS, withAgentHost, type ScreenKey } from './agentHostState';
import { rootAt } from './acceptance.steps';
import { type Model as Root } from './model';
import { fixtureModel } from '../../sidebar/page/agentFixture';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { update as sidebarUpdate } from '../../sidebar/page/update';
import { init as headerInit } from '../../header/native/model';
import { Message as HeaderMessage } from '../../header/native/message';
import { update as headerUpdate } from '../../header/native/update';

type Sender = Parameters<typeof observeScreen>[5];

/** One screen message through that screen's own update, observed by its agent host. */
const step = (root: Root, key: ScreenKey, message: SidebarMessage | HeaderMessage, sender: Sender): Root => {
  if (key === 'sidebar' && root.sidebar) {
    const before = root.sidebar.model;
    // SAFETY: the caller passes a sidebar message for the sidebar key.
    const after = sidebarUpdate(before, message as SidebarMessage).model;

    return withAgentHost(root, { model: observeScreen({ ...root, sidebar: { ...root.sidebar, model: after } }, key, message, before, after, sender) }).model;
  }
  if (key === 'header' && root.header) {
    const before = root.header.model;
    // SAFETY: the caller passes a header message for the header key.
    const after = headerUpdate(before, message as HeaderMessage).model;

    return withAgentHost(root, { model: observeScreen({ ...root, header: { ...root.header, model: after } }, key, message, before, after, sender) }).model;
  }
  throw new Error(`no ${key} screen`);
};

const apply: Appliers = {
  // SAFETY: the root calls each applier with its own screen's restore message.
  sidebar: (root, message, sender) => ({ model: step(root, 'sidebar', message as SidebarMessage, sender) }),
  // SAFETY: the root calls each applier with its own screen's restore message.
  header: (root, message, sender) => ({ model: step(root, 'header', message as HeaderMessage, sender) }),
  settings: () => { throw new Error('no settings screen'); },
};

it('undoing the agent leaves no screen with a redo entry once the redo order is empty', () => {
  const header = headerInit({ generation: 1, lifetime: 1, locale: 'en', viewer: { subject: 'user-ada', isAdmin: false }, timer: null, icon: null, actions: null });
  const initial: Root = { ...rootAt('/s/one'), agentSurface: true,
    session: { branch: 1, reporter: 1, subject: 'user-ada', isAdmin: false },
    sidebar: { lifetime: 1, model: fixtureModel() }, header: { lifetime: 1, model: header } };
  let root = withAgentHost(initial, { model: initial }).model;

  root = step(root, 'header', HeaderMessage.BellToggled(), 'agent');
  root = step(root, 'sidebar', SidebarMessage.ToggledTags(), 'page');
  root = withAgentHost(root, agentUndo(root, 1, false, false, apply)).model;
  expect(hostOf(root, 'sidebar')?.undo.undone.length, 'Cmd-Z put the person step on the sidebar redo stack').toBe(1);

  root = withAgentHost(root, agentUndo(root, 1, false, true, apply)).model;
  for (const key of SCREENS) expect(hostOf(root, key)?.undo.undone ?? [], key).toEqual([]);
});
