import { Popup as PopupConstructor } from './model';
import { Predicate, Schema } from 'effect';
// Gate tests for Settings choices as agent tools (J3), written from failure list m5 (J3a, J3c, J3e) and the brief
// codex-m5-relay.md item 4, not from the implementation. The fixture and the sidebar's real `update` build each model.
import { describe, expect, it } from 'vitest';
import { observe, pressUndo, startHost, undoAgent, type AgentHost } from '../../fk/agentSurface/host.pure';
import { admit, toolList } from '../../fk/agentSurface/surface.pure';
import { fixtureModel } from './agentFixture';
import { sidebarHostConfig } from './agentForm';
import { sidebarPolicy } from './agentPolicy';
import { sidebarUi } from './agentRecord';
import { Message } from './message';
import { type Model, type SidebarUi } from './model';
import { update } from './update';

const PopupVariants = PopupConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const config = sidebarHostConfig();

const names = (model: Model) => toolList(sidebarPolicy, model).map(tool => tool.name);

const refusal = (model: Model, name: string, args: Schema.Json) => {
  const admission = admit(sidebarPolicy, model, { name, args });

  return Predicate.isTagged(admission, 'Refused') ? admission.refusal.code : 'accepted';
};

/** The person's path: user menu, then Settings. The browser's settings arrive first, as the watcher sends them. */
const withBrowser = (theme: 'light' | 'dark' | 'system' = 'system', width: 'narrow' | 'wide' = 'narrow') =>
  update(fixtureModel(), Message.SettingsChanged({ theme, width })).model;

const openSettings = (model: Model) =>
  update(update(model, Message.OpenedPopup({ popup: PopupVariants.UserMenu.make({}) })).model, Message.PickedItem({ item: 'user:settings' })).model;

type Host = AgentHost<Model, Message, SidebarUi>;

/** Applies one message through `update` and feeds the step to the host, as the root's agent host does. */
const run = (state: { host: Host; model: Model }, message: Message, via: 'person' | 'agent' | 'system') => {
  const result = update(state.model, message);

  const host = observe(config, state.host, {
    at: state.host.log.next, asSystem: via === 'system', viaAgent: via === 'agent', message, before: state.model, after: result.model,
    effects: [], // UI choices: Cmd-Z must treat them as local steps.
  });

  return { host, model: result.model };
};

describe('J3a ChoseTheme and ChoseWidth are tools only while the Settings dialog is open', () => {
  // surface.pure: the list holds what the person may send at all (`allowed`); what the screen offers now is
  // decided at admission (`offered`, refused as `unavailable`), as for the Confluence form fields.
  it('J3a refused as unavailable with the dialog closed or only the user menu open, accepted with Settings open', () => {
    const closed = withBrowser();
    expect(refusal(closed, 'sidebar.ChoseTheme', { theme: 'dark' })).toBe('unavailable');
    expect(refusal(closed, 'sidebar.ChoseWidth', { width: 'wide' })).toBe('unavailable');
    const menu = update(closed, Message.OpenedPopup({ popup: PopupVariants.UserMenu.make({}) })).model;
    expect(refusal(menu, 'sidebar.ChoseTheme', { theme: 'dark' })).toBe('unavailable');
    const open = openSettings(closed);
    expect(open.dialog?._tag).toBe('Settings');
    expect(names(open)).toEqual(expect.arrayContaining(['sidebar.ChoseTheme', 'sidebar.ChoseWidth']));
    expect(refusal(open, 'sidebar.ChoseTheme', { theme: 'dark' })).toBe('accepted');
    expect(refusal(open, 'sidebar.ChoseWidth', { width: 'wide' })).toBe('accepted');
    const shut = update(open, Message.ClosedDialog()).model;
    expect(refusal(shut, 'sidebar.ChoseTheme', { theme: 'dark' })).toBe('unavailable');
    expect(refusal(shut, 'sidebar.ChoseWidth', { width: 'wide' })).toBe('unavailable');
  });
});

describe('J3e ChoseLanguage is not a tool', () => {
  it('J3e never listed and always refused, with the Settings dialog open or closed', () => {
    for (const model of [withBrowser(), openSettings(withBrowser())]) {
      expect(names(model)).not.toContain('sidebar.ChoseLanguage');
      expect(refusal(model, 'sidebar.ChoseLanguage', { language: 'en' })).not.toBe('accepted');
    }

    expect(Object.hasOwn(sidebarPolicy.exposures, 'ChoseLanguage')).toBe(false);
  });
});

describe('J3c the person changes the theme after the agent: undoing the agent keeps the person choice', () => {
  it('J3c agent dark, person light, undo the agent: theme stays light and no RestoredUi touches theme', () => {
    const model = openSettings(withBrowser('system'));
    let state = { host: startHost(config, model), model };
    state = run(state, Message.ChoseTheme({ theme: 'dark' }), 'agent');
    expect(sidebarUi(state.model).theme).toBe('dark');
    state = run(state, Message.ChoseTheme({ theme: 'light' }), 'person');
    expect(sidebarUi(state.model).theme).toBe('light');
    const undone = undoAgent(config, state.host, state.model);
    const patch = undone.restore?._tag === 'RestoredUi' ? undone.restore.patch : {};
    expect(patch).not.toHaveProperty('theme');
    const after = undone.restore ? update(state.model, undone.restore).model : state.model;
    expect(sidebarUi(after).theme).toBe('light');
  });
  it('J3c control: with no person choice after it, undoing the agent puts the theme back to the value before', () => {
    const model = openSettings(withBrowser('system'));
    let state = { host: startHost(config, model), model };
    state = run(state, Message.ChoseTheme({ theme: 'dark' }), 'agent');
    const undone = undoAgent(config, state.host, state.model);
    expect(undone.restore).not.toBeNull();
    expect(sidebarUi(update(state.model, undone.restore!).model).theme).toBe('system');
  });
  it('J3c width: agent wide, person narrow, undo the agent leaves narrow', () => {
    const model = openSettings(withBrowser('system', 'narrow'));
    let state = { host: startHost(config, model), model };
    state = run(state, Message.ChoseWidth({ width: 'wide' }), 'agent');
    state = run(state, Message.ChoseWidth({ width: 'narrow' }), 'person');
    const undone = undoAgent(config, state.host, state.model);
    const after = undone.restore ? update(state.model, undone.restore).model : state.model;
    expect(sidebarUi(after).width).toBe('narrow');
  });
  it('J3c Cmd-Z after the person choice undoes the person choice first, back to the agent value (never null)', () => {
    const model = openSettings(withBrowser('system'));
    let state = { host: startHost(config, model), model };
    state = run(state, Message.ChoseTheme({ theme: 'dark' }), 'agent');
    state = run(state, Message.ChoseTheme({ theme: 'light' }), 'person');
    const pressed = pressUndo(config, state.host, state.model, false);
    expect(pressed.restore).not.toBeNull();
    expect(sidebarUi(update(state.model, pressed.restore!).model).theme).toBe('dark');
  });
});
