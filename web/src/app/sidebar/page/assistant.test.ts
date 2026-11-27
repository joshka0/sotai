// @vitest-environment jsdom
// FD-50 to FD-52 (docs/foldkit/shell-parity-failures-5.md): the assistant settings dialog.
import { expect as sceneExpect, given, role, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../../api';
import { type AssistantSettingsValue } from './accountSchemas';
import { UpdateAssistantModel } from './assistantCommand';
import { shows, only, run, runCommand, start, text, useEnglish } from './dialogs.steps';
import { Message } from './message';
import { type Model } from './model';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); });

const cursor = (overrides: Partial<Extract<AssistantSettingsValue, { runtime: 'cursor' }>> = {}): AssistantSettingsValue => ({
  runtime: 'cursor', model: 'auto', apiKeyConfigured: false, apiKeySource: 'none', apiKeyName: null, personalKeysAllowed: true, encryptionAvailable: true, runtimeAvailable: true, ...overrides,
});

const opened = (settings: AssistantSettingsValue | null, ...more: Parameters<typeof run>[1][]): Model =>
  run(start(), Message.PickedItem({ item: 'user:assistantSettings' }), Message.LoadedAssistantSettings({ settings }), ...more).model;

const KEY_INPUT = '#sidebar-assistant-key';

const MODEL = role('combobox', { name: /^Model/ });

const MODELS = Message.LoadedAssistantModels({ models: { items: [{ id: 'auto', label: 'Auto', description: null }, { id: 'composer-2', label: 'Composer 2', description: null }] } });

describe('FD-50 the summary and the source', () => {
  it('Off shows its summary and no key form', () => {
    shows(given(opened({ runtime: 'off' })), sceneExpect(selector('dialog')).toContainText(text('assistant.runtime.isOff')), sceneExpect(selector(KEY_INPUT)).not.toExist());
  });

  it('Bedrock shows its summary and no key form', () => {
    const bedrock: AssistantSettingsValue = { runtime: 'bedrock', model: 'anthropic.claude-sonnet', credentialSource: 'instance role', credentialReadiness: 'ready' };
    shows(given(opened(bedrock)), sceneExpect(selector('dialog')).toContainText(text('assistant.runtime.bedrock')), sceneExpect(selector('dialog')).toContainText(text('assistant.runtime.readiness.ready')), sceneExpect(selector(KEY_INPUT)).not.toExist());
  });

  it.each(['personal', 'space', 'instance', 'environment', 'none'] as const)('the %s key source and the key name show', source => {
    const model = opened(cursor({ apiKeySource: source, apiKeyConfigured: source !== 'none', apiKeyName: source === 'none' ? null : 'work laptop' }));
    shows(given(model), sceneExpect(selector('dialog')).toContainText(text(`assistant.settings.sources.${source}`)));

    if (source !== 'none') shows(given(model), sceneExpect(selector('dialog')).toContainText('work laptop'));
  });
});

describe('FD-51 what the server can do', () => {
  it.each([['no runtime', { runtimeAvailable: false }], ['no key encryption', { encryptionAvailable: false }]] as const)('with %s the key field and Save are off', (_label, overrides) => {
    const model = opened(cursor(overrides), Message.TypedAssistantKey({ filled: true }));
    shows(given(model), sceneExpect(selector(KEY_INPUT)).toBeDisabled(), sceneExpect(role('button', { name: new RegExp(text('assistant.settings.save')) })).toBeDisabled());
    expect(only(run(model, Message.SubmittedAssistantKey()).commands, 'SidebarSaveAssistantKey')).toEqual([]);
  });

  it('with personal keys off the form is hidden, the shared-key note shows and nothing is saved', () => {
    const model = opened(cursor({ personalKeysAllowed: false }), Message.TypedAssistantKey({ filled: true }));
    shows(given(model), sceneExpect(selector(KEY_INPUT)).not.toExist(), sceneExpect(selector('dialog')).toContainText(/shared .* AI key managed by an administrator/));
    expect(only(run(model, Message.SubmittedAssistantKey()).commands, 'SidebarSaveAssistantKey')).toEqual([]);
  });

  it('with personal keys off a stale personal key can still be forgotten', () => {
    const model = opened(cursor({ personalKeysAllowed: false, apiKeySource: 'personal', apiKeyConfigured: true, apiKeyName: 'old laptop' }));
    shows(given(model), sceneExpect(role('button', { name: text('assistant.settings.disconnect') })).toBeEnabled());
    const asked = run(model, Message.AskedConfirm({ kind: 'forget', id: '' }), Message.ConfirmedConfirm());
    expect(only(asked.commands, 'SidebarForgetAssistantKey')).toHaveLength(1);
  });
});

describe('FD-52 the model', () => {
  it('is off while the models load and without a key, and on with a key and a loaded list', () => {
    shows(given(opened(cursor({ apiKeyConfigured: true, apiKeySource: 'personal' }))), sceneExpect(MODEL).toBeDisabled());
    shows(given(opened(cursor(), MODELS)), sceneExpect(MODEL).toBeDisabled());
    shows(given(opened(cursor({ apiKeyConfigured: true, apiKeySource: 'personal' }), MODELS)), sceneExpect(MODEL).toBeEnabled());
  });

  it('without a key a model choice sends nothing', () => {
    expect(only(run(opened(cursor(), MODELS), Message.ChoseAssistantModel({ model: 'composer-2' })).commands, 'SidebarUpdateAssistantModel')).toEqual([]);
  });

  it('a choice saves, and a saved one reloads the settings', async () => {
    vi.spyOn(api, 'setAssistantModel').mockResolvedValue(undefined as never);
    const model = opened(cursor({ apiKeyConfigured: true, apiKeySource: 'personal' }), MODELS);
    const chosen = run(model, Message.ChoseAssistantModel({ model: 'composer-2' }));
    expect(only(chosen.commands, 'SidebarUpdateAssistantModel').map(command => command.args)).toEqual([{ space: 'one', model: 'composer-2', locale: 'en' }]);
    const { message } = await runCommand(UpdateAssistantModel({ space: 'one', model: 'composer-2', locale: 'en' }));
    expect(api.setAssistantModel).toHaveBeenCalledWith('composer-2', 'one');
    expect(only(run(chosen.model, message).commands, 'SidebarLoadAssistantSettings')).toHaveLength(1);
  });

  it('a refused save shows a toast and does not reload', async () => {
    vi.spyOn(api, 'setAssistantModel').mockRejectedValue(new ApiError(500, 'boom'));
    const { message, toasts } = await runCommand(UpdateAssistantModel({ space: 'one', model: 'composer-2', locale: 'en' }));
    expect(message).toEqual(Message.AssistantWorkSettled({ work: 'model', ok: false }));
    expect(toasts.map(toast => toast.tone)).toEqual(['error']);
    expect(run(opened(cursor({ apiKeyConfigured: true })), message).commands).toEqual([]);
  });
});
