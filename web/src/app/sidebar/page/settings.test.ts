// @vitest-environment jsdom
// FD-10 to FD-15 (docs/foldkit/shell-parity-failures-5.md): the Settings dialog.
import { expect as sceneExpect, given, keydown, Mount, role, scene, selector, type as typeText, expectHandled } from 'foldkit/scene';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../../api';
import * as languages from '../../../i18n';
import { getSettings } from '../../settingsStore';
import { context, dialogMount, dialogScene, names, only, run, runCommand, start, text, useEnglish, type SceneSteps } from './dialogs.steps';
import { Message } from './message';
import { ApplyTheme, ApplyWidth, ChangeLanguage, SaveName, SaveUsername } from './settingsCommand';
import { FocusElement } from './command';

vi.mock('../../../i18n', async importOriginal => ({ ...(await importOriginal<typeof import('../../../i18n')>()), setUiLanguage: vi.fn(async () => {}) }));

beforeAll(useEnglish);

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

const opened = (overrides = {}) => run(start({ userName: 'Ivan Kovalenko', username: 'ivan.kov', ...overrides }), Message.PickedItem({ item: 'user:settings' })).model;

const settings = (model: ReturnType<typeof opened>) => (model.dialog?._tag === 'Settings' ? model.dialog : (() => { throw new Error('Settings is not open'); })());

describe('FD-10 the name field', () => {
  it('a blank name shows the toast and puts the saved name back', () => {
    const result = run(opened(), Message.EditedName({ value: '   ' }), Message.CommittedName());
    expect(settings(result.model).name).toBe('Ivan Kovalenko');
    expect(names(result.commands)).toContain('SidebarRefuseEmptyName');
    expect(only(result.commands, 'SidebarSaveName')).toEqual([]);
  });

  it('an unchanged name, however it is padded, sends nothing', () => {
    const result = run(opened(), Message.EditedName({ value: '  Ivan Kovalenko  ' }), Message.CommittedName());
    expect(only(result.commands, 'SidebarSaveName')).toEqual([]);
    expect(settings(result.model).name).toBe('Ivan Kovalenko');
  });

  it('Enter and then blur send the new name once', () => {
    const result = run(opened(), Message.EditedName({ value: ' Ivan Petrenko ' }), Message.CommittedName(), Message.CommittedName());
    expect(only(result.commands, 'SidebarSaveName').map(command => command.args)).toEqual([{ name: 'Ivan Petrenko', previous: 'Ivan Kovalenko', locale: 'en' }]);
  });
});

describe('FD-11 a name save settles', () => {
  it('a refused save puts the previous name back and shows the failure toast', async () => {
    vi.spyOn(api, 'updateMyPreferences').mockRejectedValue(new ApiError(500, 'boom'));
    const { message, toasts } = await runCommand(SaveName({ name: 'Ivan Petrenko', previous: 'Ivan Kovalenko', locale: 'en' }));
    expect(message).toEqual(Message.NameSettled({ ok: false, previous: 'Ivan Kovalenko' }));
    expect(toasts.map(toast => toast.tone)).toEqual(['error']);
    const saving = run(opened(), Message.EditedName({ value: 'Ivan Petrenko' }), Message.CommittedName());
    expect(settings(run(saving.model, message).model)).toMatchObject({ name: 'Ivan Kovalenko', savedName: 'Ivan Kovalenko' });
  });

  it('a name the server refuses as empty (400) shows the required text, not the generic failure', async () => {
    vi.spyOn(api, 'updateMyPreferences').mockRejectedValue(new ApiError(400, 'name required'));
    const refused = await runCommand(SaveName({ name: 'Ivan', previous: 'Ivan Kovalenko', locale: 'en' }));
    expect(refused.toasts.map(toast => toast.text)).toEqual(["Name can't be empty"]);
  });

  it('a success asks the session to refresh, also when the dialog closed before the answer', () => {
    const closed = run(opened(), Message.ClosedDialog()).model;
    expect(run(closed, Message.NameSettled({ ok: true, previous: 'Ivan Kovalenko' })).outs).toEqual([{ _tag: 'RefreshSession' }]);
    expect(run(opened(), Message.NameSettled({ ok: true, previous: 'Ivan Kovalenko' })).outs).toEqual([{ _tag: 'RefreshSession' }]);
  });

  it('a refused save of a closed dialog asks for no refresh', () => {
    const closed = run(opened(), Message.ClosedDialog()).model;
    expect(run(closed, Message.NameSettled({ ok: false, previous: 'Ivan Kovalenko' })).outs).toEqual([]);
  });
});

describe('FD-12 Escape and closing', () => {
  it('reverting a name or a handle restores it, sends nothing and keeps the dialog open', () => {
    const result = run(opened(), Message.EditedName({ value: 'Draft' }), Message.RevertedName(), Message.EditedUsername({ value: 'draft' }), Message.RevertedUsername());
    expect(settings(result.model)).toMatchObject({ name: 'Ivan Kovalenko', username: 'ivan.kov' });
    expect(result.commands.filter(command => command.name.startsWith('SidebarSave'))).toEqual([]);
  });

  it('closing the dialog sends focus back to the menu trigger', () => {
    const result = run(opened(), Message.ClosedDialog());
    expect(result.model.dialog).toBeNull();
    expect(only(result.commands, 'SidebarFocusElement').map(command => command.args)).toEqual([{ id: 'sidebar-user-menu-trigger' }]);
  });

  it('focusing a trigger that is gone (sign-out removed it) does not fail', async () => {
    await expect(runCommand(FocusElement({ id: 'sidebar-user-menu-trigger' }))).resolves.toMatchObject({ message: Message.EffectFinished() });
  });
});

describe('FD-13 the handle', () => {
  it('@Ivan.K is saved as ivan.k', () => {
    const result = run(opened(), Message.EditedUsername({ value: '@Ivan.K' }), Message.CommittedUsername());
    expect(only(result.commands, 'SidebarSaveUsername').map(command => command.args)).toEqual([{ username: 'ivan.k', previous: 'ivan.kov', locale: 'en' }]);
    expect(settings(result.model).username).toBe('ivan.k');
  });

  it('a cleared handle is sent as null', () => {
    const result = run(opened(), Message.EditedUsername({ value: '' }), Message.CommittedUsername());
    expect(only(result.commands, 'SidebarSaveUsername').map(command => command.args)).toEqual([{ username: null, previous: 'ivan.kov', locale: 'en' }]);
  });

  it('a taken handle (409) shows the taken toast, and the field goes back', async () => {
    vi.spyOn(api, 'updateMyPreferences').mockRejectedValue(new ApiError(409, 'taken'));
    const { message, toasts } = await runCommand(SaveUsername({ username: 'ivan.k', previous: 'ivan.kov', locale: 'en' }));
    expect(toasts).toHaveLength(1);
    expect(toasts[0]?.text).toBe('That username is already taken');
    const saving = run(opened(), Message.EditedUsername({ value: 'ivan.k' }), Message.CommittedUsername());
    expect(settings(run(saving.model, message).model)).toMatchObject({ username: 'ivan.kov', savedUsername: 'ivan.kov' });
  });
});

describe('FD-14 theme, width and language', () => {
  it('choosing a theme and a width writes the settings store', async () => {
    await runCommand(ApplyTheme({ theme: 'dark' }));
    await runCommand(ApplyWidth({ width: 'wide' }));
    expect(getSettings()).toEqual({ theme: 'dark', width: 'wide' });
    expect(localStorage.getItem('sotai:theme')).toBe('"dark"');
  });

  it('the dialog shows the theme and width that the store reports, also when another place changed them', () => {
    expect(settings(run(opened(), Message.SettingsChanged({ theme: 'dark', width: 'wide' })).model)).toMatchObject({ theme: 'dark', width: 'wide' });
  });

  it('choosing a language calls setUiLanguage with it', async () => {
    await runCommand(ChangeLanguage({ language: 'de', locale: 'en' }));
    expect(languages.setUiLanguage).toHaveBeenCalledWith('de');
  });

  describe('invalid stored settings', () => {
    let fresh: typeof import('../../settingsStore');
    beforeEach(async () => {
      localStorage.setItem('sotai:theme', '"purple"');
      localStorage.setItem('sotai:width', '"huge"');
      vi.resetModules();
      fresh = await import('../../settingsStore');
    });
    it('a stored theme that is not a choice reads as the default', () => {
      expect(fresh.getSettings()).toEqual({ theme: 'system', width: 'wide' });
    });
  });
});

describe('FD-15 a session change', () => {
  it('a new name or handle from the session replaces the drafts', () => {
    const editing = run(opened(), Message.EditedName({ value: 'Half typed' }), Message.EditedUsername({ value: 'half' })).model;
    const synced = run(editing, Message.Synced({ context: context({ userName: 'Ivan Petrenko', username: 'ivan.p' }) })).model;
    expect(settings(synced)).toMatchObject({ name: 'Ivan Petrenko', savedName: 'Ivan Petrenko', username: 'ivan.p', savedUsername: 'ivan.p' });
  });

  it('a change of one field keeps the draft of the other', () => {
    const editing = run(opened(), Message.EditedUsername({ value: 'half' })).model;
    const synced = run(editing, Message.Synced({ context: context({ userName: 'Ivan Petrenko', username: 'ivan.kov' }) })).model;
    expect(settings(synced)).toMatchObject({ name: 'Ivan Petrenko', username: 'half' });
  });
});

describe('FD-12 FD-13 FD-14 what the dialog draws', () => {
  // The sidebar's root view mounts WatchSettings (it keeps the browser settings current while the dialog is closed);
  // the dialog reads what that mount delivered, so the model gets the same message here.
  const draws = (model: ReturnType<typeof opened>, ...steps: SceneSteps) => scene(dialogScene,
    given(run(model, Message.SettingsChanged({ theme: 'system', width: 'narrow' })).model), Mount.resolveAll(dialogMount), ...steps);

  const nameBox = role('textbox', { name: text('settings.name.label') });

  it('shows the name, the handle, the width, the theme and the language', () => {
    draws(opened(), sceneExpect(nameBox).toHaveValue('Ivan Kovalenko'), sceneExpect(role('textbox', { name: text('settings.username.label') })).toHaveValue('ivan.kov'),
      sceneExpect(role('group', { name: text('settings.width.label') })).toExist(), sceneExpect(role('group', { name: text('settings.theme.label') })).toExist(),
      sceneExpect(role('group', { name: text('settings.language.label') })).toExist());
  });

  it('shows the preview line only when the saved handle would differ from what was typed', () => {
    const preview = text('settings.username.willBeSaved', { username: 'ivan.k' });
    draws(run(opened(), Message.EditedUsername({ value: '@Ivan.K' })).model, sceneExpect(selector('dialog')).toContainText(preview));
    draws(run(opened(), Message.EditedUsername({ value: 'ivan.k' })).model, sceneExpect(selector('dialog')).not.toContainText(preview));
  });

  it('Escape in the name field puts the saved name back and is handled, so the dialog stays open', () => {
    draws(opened(), typeText(nameBox, 'Half typed'), sceneExpect(nameBox).toHaveValue('Half typed'), keydown(nameBox, 'Escape'), expectHandled(), sceneExpect(nameBox).toHaveValue('Ivan Kovalenko'));
  });
});
