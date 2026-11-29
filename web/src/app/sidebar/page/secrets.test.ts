// @vitest-environment jsdom
// FD-30 and FD-32 (docs/foldkit/shell-parity-failures-5.md): no secret enters a Model, Message or Command argument; a saved key leaves its input.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../../api';
import { ASSISTANT_KEY_INPUT, SaveAssistantKey } from './assistantCommand';
import { CONFLUENCE_TOKEN_INPUT } from './confluenceCommand';
import { drive, names, only, recordedJson, run, runCommand, start, useEnglish } from './dialogs.steps';
import { KEY_INPUT, SaveKey } from './keyCommand';
import { Message } from './message';
import { clearToken, heldToken } from './tokenReveal';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); clearToken(); });

const API_TOKEN = 'folio_pat_9f3c1d7a52e84b06a1c3e5f7092b4d68';

const ASSISTANT_KEY = 'crsr_7b2e41c0d95a38f6b1e4a07c52d9836f';

const SPACE_KEY = 'crsr_space_41d8a6f0c27b95e3d10f8a64b7c2e953';

const CONFLUENCE_TOKEN = 'ATATT3xFfGF0_confluence_8d41b7e2c60a95f3';

/** The save commands of the two keys differ in the message they answer with: a test runs either. */
type Runnable = Parameters<typeof runCommand>[0];

const field = (id: string, value: string) => {
  const input = document.createElement('input');
  input.id = id;
  input.value = value;
  document.body.append(input);

  return input;
};

const cursor = { runtime: 'cursor', model: 'auto', apiKeyConfigured: false, apiKeySource: 'none', apiKeyName: null, personalKeysAllowed: true, encryptionAvailable: true, runtimeAvailable: true } as const;

const sharedKeyInfo = { configured: false, apiKeyName: null, email: null, updatedAt: null, updatedBy: null, encryptionAvailable: true, runtimeAvailable: true };

describe('FD-30 a recorded session holds no secret', () => {
  it('a new API token, an assistant key, a space key and a Confluence token never appear in a Model, Message or Command argument', async () => {
    vi.spyOn(api, 'createApiToken').mockResolvedValue({ id: 'tok-1', name: 'MCP on my laptop', scopes: ['read'], createdAt: '2026-11-04T09:00:00.000Z', lastUsedAt: null, token: API_TOKEN } as never);
    vi.spyOn(api, 'listApiTokens').mockResolvedValue({ tokens: [{ id: 'tok-1', name: 'MCP on my laptop', scopes: ['read'], createdAt: '2026-11-04T09:00:00.000Z', lastUsedAt: null }] } as never);
    vi.spyOn(api, 'listOAuthConnections').mockResolvedValue({ connections: [] } as never);
    vi.spyOn(api, 'saveAssistantKey').mockResolvedValue({ apiKeyName: 'work laptop' } as never);
    vi.spyOn(api, 'getAssistantSettings').mockResolvedValue(cursor as never);
    vi.spyOn(api, 'getAssistantModels').mockResolvedValue({ items: [] } as never);
    vi.spyOn(api, 'saveSpaceAssistantKey').mockResolvedValue({ apiKeyName: 'shared' } as never);
    vi.spyOn(api, 'getSpaceAssistantKey').mockResolvedValue(sharedKeyInfo as never);
    vi.spyOn(api, 'startConfluenceImport').mockResolvedValue({ id: 'job-1' } as never);
    vi.spyOn(api, 'getConfluenceCredentials').mockResolvedValue({ credentials: [] } as never);
    vi.spyOn(api, 'getImportJob').mockResolvedValue({ id: 'job-1', status: 'done', total: 1, done: 1, currentTitle: null, error: null, targetSpace: 'one' } as never);
    vi.spyOn(api, 'getAssistantSettings').mockResolvedValue(cursor as never);
    const everything = ['SidebarCreateToken', 'SidebarLoadTokens', 'SidebarLoadConnections', 'SidebarSaveAssistantKey', 'SidebarLoadAssistantSettings', 'SidebarLoadAssistantModels', 'SidebarSaveKey', 'SidebarLoadKey', 'SidebarStartConfluenceImport', 'SidebarLoadConfluenceCredentials', 'SidebarPollImportJob', 'SidebarCopyRevealed'];

    const tokens = await drive(run(start({ memberships: { one: 'admin' } })).model, [
      Message.PickedItem({ item: 'user:tokens' }), Message.OpenedCreateToken(), Message.EditedTokenName({ value: 'MCP on my laptop' }), Message.SubmittedToken(),
    ], everything);

    expect(heldToken()).toBe(API_TOKEN);

    field(ASSISTANT_KEY_INPUT, ASSISTANT_KEY);

    const assistant = await drive(tokens.model, [
      Message.PickedItem({ item: 'user:assistantSettings' }), Message.LoadedAssistantSettings({ settings: cursor }), Message.TypedAssistantKey({ filled: true }), Message.SubmittedAssistantKey(),
    ], everything);

    field(KEY_INPUT, SPACE_KEY);

    const space = await drive(assistant.model, [
      Message.PickedItem({ item: 'space:assistantKey' }), Message.LoadedKey({ info: sharedKeyInfo, error: null }), Message.TypedKey({ filled: true }), Message.SubmittedDialog(),
    ], everything);

    field(CONFLUENCE_TOKEN_INPUT, CONFLUENCE_TOKEN);

    const confluence = await drive(space.model, [
      Message.PickedItem({ item: 'user:import' }), Message.EditedConfluenceField({ field: 'pageUrl', value: 'https://wiki.example.com/pages/viewpage.action?pageId=1' }),
      Message.TypedConfluenceToken({ filled: true }), Message.SubmittedConfluenceImport(),
    ], everything);

    const sent = [tokens, assistant, space, confluence].map(step => step.recorded);

    for (const secret of [API_TOKEN, ASSISTANT_KEY, SPACE_KEY, CONFLUENCE_TOKEN]) {
      for (const recorded of sent) expect(recordedJson(recorded)).not.toContain(secret);
    }

    // The run did reach each secret: the commands that carry them were really executed.
    expect(sent.flatMap(recorded => names(recorded.commands))).toEqual(expect.arrayContaining(['SidebarCreateToken', 'SidebarSaveAssistantKey', 'SidebarSaveKey', 'SidebarStartConfluenceImport']));
    expect(api.startConfluenceImport).toHaveBeenCalledWith(expect.objectContaining({ auth: expect.objectContaining({ token: CONFLUENCE_TOKEN }) }));
    expect(api.saveSpaceAssistantKey).toHaveBeenCalledWith('one', SPACE_KEY);
  });
});

describe('FD-32 a key and its input', () => {
  it.each([
    ['assistant key', ASSISTANT_KEY_INPUT, 'saveAssistantKey', () => SaveAssistantKey({ locale: 'en' })],
    ['space key', KEY_INPUT, 'saveSpaceAssistantKey', () => SaveKey({ space: 'one', locale: 'en' })],
  ] as const)('a saved %s leaves its input', async (_label, id, method, command) => {
    vi.spyOn(api, method).mockResolvedValue({ apiKeyName: 'work laptop' } as never);
    const input = field(id, ASSISTANT_KEY);
    await runCommand(command() as Runnable);
    expect(input.value).toBe('');
  });

  it.each([
    ['assistant key', ASSISTANT_KEY_INPUT, 'saveAssistantKey', () => SaveAssistantKey({ locale: 'en' }), Message.AssistantWorkSettled({ work: 'save', ok: false })],
    ['space key', KEY_INPUT, 'saveSpaceAssistantKey', () => SaveKey({ space: 'one', locale: 'en' }), Message.SavedKey({ ok: false })],
  ] as const)('a refused %s stays in its input, with a toast', async (_label, id, method, command, settled) => {
    vi.spyOn(api, method).mockRejectedValue(new ApiError(400, 'invalid key'));
    const input = field(id, 'crsr_typo');
    const { message, toasts } = await runCommand(command() as Runnable);
    expect(message).toEqual(settled);
    expect(input.value).toBe('crsr_typo');
    expect(toasts.map(toast => toast.tone)).toEqual(['error']);
  });

  it.each([
    ['assistant key', ASSISTANT_KEY_INPUT, 'saveAssistantKey', () => SaveAssistantKey({ locale: 'en' })],
    ['space key', KEY_INPUT, 'saveSpaceAssistantKey', () => SaveKey({ space: 'one', locale: 'en' })],
  ] as const)('a %s that Cursor refuses (400) says that the check failed', async (_label, id, method, command) => {
    vi.spyOn(api, method).mockRejectedValue(new ApiError(400, 'invalid key'));
    field(id, 'crsr_typo');
    const { toasts } = await runCommand(command() as Runnable);
    expect(toasts.map(toast => toast.text)).toEqual(["Cursor didn't confirm the key. Check it or create a new one."]);
  });

  it('the typed-key flag is the only trace in the Model, and a saved key resets it', () => {
    const typed = run(start(), Message.PickedItem({ item: 'user:assistantSettings' }), Message.LoadedAssistantSettings({ settings: cursor }), Message.TypedAssistantKey({ filled: true }));
    expect(only(run(typed.model, Message.SubmittedAssistantKey()).commands, 'SidebarSaveAssistantKey')).toHaveLength(1);
    const saved = run(typed.model, Message.SubmittedAssistantKey(), Message.AssistantWorkSettled({ work: 'save', ok: true })).model;
    expect(saved.dialog).toMatchObject({ _tag: 'AssistantSettings', hasKey: false, working: 'none' });
  });
});
