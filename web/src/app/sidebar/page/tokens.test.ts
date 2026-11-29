// @vitest-environment jsdom
// FD-31 and FD-40 to FD-43 (docs/foldkit/shell-parity-failures-5.md): the API tokens dialog and connected apps.
import { expect as sceneExpect, given, role, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../../api';
import { shows, drive, names, only, run, runCommand, start, useEnglish } from './dialogs.steps';
import { Message } from './message';
import { type Model } from './model';
import { clearToken, heldToken } from './tokenReveal';
import { CopyRevealed, DisconnectApp, LoadConnections, LoadTokens } from './tokensCommand';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); clearToken(); });

const NEW_TOKEN = 'folio_pat_9f3c1d7a52e84b06a1c3e5f7092b4d68';

const row = (id: string, name: string) => ({ id, name, scopes: ['read' as const], createdAt: '2026-11-01T09:00:00.000Z', lastUsedAt: null });

const CI = row('tok-ci', 'CI deploy');

const LAPTOP = row('tok-laptop', 'MCP on my laptop');

const app = { id: 'app-1', clientName: 'Claude Desktop', redirectHost: 'claude.ai', scopes: ['read' as const], createdAt: '2026-11-01T09:00:00.000Z', lastUsedAt: null };

const opened = (...more: Parameters<typeof run>[1][]) => run(start(), Message.PickedItem({ item: 'user:tokens' }), Message.LoadedTokens({ tokens: [CI, LAPTOP] }), Message.LoadedConnections({ connections: [app] }), ...more).model;

const tokens = (model: Model) => (model.dialog?._tag === 'Tokens' ? model.dialog : (() => { throw new Error('API tokens is not open'); })());

const createButton = role('button', { name: 'Create' });

describe('FD-31 the new token is shown once', () => {
  const created = async () => {
    vi.spyOn(api, 'createApiToken').mockResolvedValue({ ...CI, id: 'tok-new', token: NEW_TOKEN } as never);
    vi.spyOn(api, 'listApiTokens').mockResolvedValue({ tokens: [CI, LAPTOP] } as never);
    const result = await drive(opened(Message.OpenedCreateToken(), Message.EditedTokenName({ value: 'Release script' })), [Message.SubmittedToken()], ['SidebarCreateToken', 'SidebarLoadTokens']);

    return result.model;
  };

  it('the token is on screen while the reveal is open, in the box and in the connection snippet', async () => {
    const model = await created();
    expect(tokens(model).reveal).toBe(true);
    shows(given(model), sceneExpect(selector('code')).toHaveText(NEW_TOKEN), sceneExpect(selector('pre')).toContainText(`Bearer ${NEW_TOKEN}`));
  });

  it('after Dismiss the token is gone and the snippet shows the placeholder', async () => {
    const dismissed = run(await created(), Message.DismissedReveal());
    expect(names(dismissed.commands)).toContain('SidebarClearTokenReveal');
    await runCommand(only(dismissed.commands, 'SidebarClearTokenReveal')[0]!);
    expect(heldToken()).toBeNull();
    shows(given(dismissed.model), sceneExpect(selector('pre')).toContainText('Bearer <your token>'), sceneExpect(selector('code')).not.toExist());
  });

  it('closing and reopening the dialog let go of the token', async () => {
    const model = await created();
    expect(names(run(model, Message.ClosedDialog()).commands)).toContain('SidebarClearTokenReveal');
    expect(names(run(model, Message.PickedItem({ item: 'user:tokens' })).commands)).toContain('SidebarClearTokenReveal');
  });

  it('a token that arrives after the dialog closed is let go at once', async () => {
    const model = await created();
    const closed = run(model, Message.ClosedDialog()).model;
    expect(heldToken()).toBe(NEW_TOKEN);
    const late = run(closed, Message.TokenCreated({ ok: true }));
    expect(names(late.commands)).toEqual(['SidebarClearTokenReveal']);
    await runCommand(late.commands[0]!);
    expect(heldToken()).toBeNull();
  });
});

describe('FD-40 the token list', () => {
  it('a failed list shows the quiet not-live line and no error', () => {
    const model = run(start(), Message.PickedItem({ item: 'user:tokens' }), Message.LoadedTokens({ tokens: null })).model;
    shows(given(model), sceneExpect(selector('dialog')).toContainText("The server hasn't been updated yet"), sceneExpect(selector('[role="alert"]')).not.toExist());
  });

  it('an empty list shows its hint', () => {
    const model = run(start(), Message.PickedItem({ item: 'user:tokens' }), Message.LoadedTokens({ tokens: [] })).model;
    shows(given(model), sceneExpect(selector('dialog')).toContainText('No tokens yet.'));
  });

  it('a list that cannot be read is the null answer, whatever the failure', async () => {
    vi.spyOn(api, 'listApiTokens').mockRejectedValue(new ApiError(404, 'not found'));
    expect((await runCommand(LoadTokens())).message).toEqual(Message.LoadedTokens({ tokens: null }));
  });
});

describe('FD-41 Create', () => {
  const form = (...more: Parameters<typeof run>[1][]) => opened(Message.OpenedCreateToken(), ...more);

  it('is off for a blank name, for no scope and while busy, and on for a named token with a scope', () => {
    shows(given(form()), sceneExpect(createButton).toBeDisabled());
    shows(given(form(Message.EditedTokenName({ value: '   ' }))), sceneExpect(createButton).toBeDisabled());
    shows(given(form(Message.EditedTokenName({ value: 'Release script' }))), sceneExpect(createButton).toBeEnabled());
    shows(given(form(Message.EditedTokenName({ value: 'Release script' }), Message.ToggledTokenScope({ scope: 'read' }))), sceneExpect(createButton).toBeDisabled());
    shows(given(form(Message.EditedTokenName({ value: 'Release script' }), Message.SubmittedToken())), sceneExpect(role('button', { name: 'Creating…' })).toBeDisabled());
  });

  it('a second submit while busy sends one request', () => {
    const result = run(form(Message.EditedTokenName({ value: 'Release script' })), Message.SubmittedToken(), Message.SubmittedToken());
    expect(only(result.commands, 'SidebarCreateToken').map(command => command.args)).toEqual([{ name: 'Release script', scopes: ['read'], locale: 'en' }]);
  });

  it('a refused create shows a toast, keeps the form and its name, and enables Create again', async () => {
    vi.spyOn(api, 'createApiToken').mockRejectedValue(new ApiError(500, 'boom'));
    const sending = run(form(Message.EditedTokenName({ value: 'Release script' })), Message.SubmittedToken());
    const { message, toasts } = await runCommand(only(sending.commands, 'SidebarCreateToken')[0]!);
    expect(toasts.map(toast => toast.tone)).toEqual(['error']);
    const after = run(sending.model, message).model;
    expect(tokens(after).creating).toEqual({ name: 'Release script', read: true, write: false, busy: false });
    expect(heldToken()).toBeNull();
    shows(given(after), sceneExpect(createButton).toBeEnabled());
  });
});

describe('FD-42 Revoke', () => {
  it('asks inline and names the token', () => {
    shows(given(opened(Message.AskedConfirm({ kind: 'token', id: CI.id }))), sceneExpect(role('alertdialog', { name: 'Revoke this token?' })).toContainText('The token "CI deploy" will stop working'));
  });

  it('Cancel changes nothing', () => {
    const before = opened();
    expect(run(before, Message.AskedConfirm({ kind: 'token', id: CI.id }), Message.CancelledConfirm()).model).toEqual(before);
  });

  it('a refusal keeps the question open with a toast, and the row stays', async () => {
    vi.spyOn(api, 'revokeApiToken').mockRejectedValue(new ApiError(500, 'boom'));
    const asked = opened(Message.AskedConfirm({ kind: 'token', id: CI.id }));
    const confirmed = run(asked, Message.ConfirmedConfirm());
    const { message, toasts } = await runCommand(only(confirmed.commands, 'SidebarRevokeToken')[0]!);
    expect(toasts.map(toast => toast.tone)).toEqual(['error']);
    expect(tokens(run(confirmed.model, message).model)).toMatchObject({ confirm: { kind: 'token', id: CI.id, pending: false }, list: { _tag: 'Ready', value: [CI, LAPTOP] } });
  });

  it('a success removes the row from the list', async () => {
    vi.spyOn(api, 'revokeApiToken').mockResolvedValue(undefined as never);
    vi.spyOn(api, 'listApiTokens').mockResolvedValue({ tokens: [LAPTOP] } as never);
    const confirmed = run(opened(Message.AskedConfirm({ kind: 'token', id: CI.id })), Message.ConfirmedConfirm());
    expect(only(confirmed.commands, 'SidebarRevokeToken').map(command => command.args)).toEqual([{ id: CI.id, locale: 'en' }]);
    const { model } = await drive(confirmed.model, [Message.ConfirmSettled({ kind: 'token', ok: true })], ['SidebarLoadTokens']);
    expect(tokens(model).confirm).toBeNull();
    expect(tokens(model).list).toEqual({ _tag: 'Ready', value: [LAPTOP] });
    shows(given(model), sceneExpect(role('button', { name: 'Revoke CI deploy' })).not.toExist(), sceneExpect(role('button', { name: 'Revoke MCP on my laptop' })).toExist());
  });
});

describe('FD-43 connected apps and Copy', () => {
  it('the section hides when the list cannot be read', async () => {
    vi.spyOn(api, 'listOAuthConnections').mockRejectedValue(new ApiError(404, 'not found'));
    const answer = (await runCommand(LoadConnections({ first: false }))).message;
    expect(answer).toEqual(Message.LoadedConnections({ connections: null }));
    shows(given(run(opened(), answer).model), sceneExpect(selector('dialog')).not.toContainText('Connected apps'));
    shows(given(opened()), sceneExpect(selector('dialog')).toContainText('Connected apps'));
  });

  it('Disconnect asks inline with the app name, and a refusal keeps the question', async () => {
    vi.spyOn(api, 'revokeOAuthConnection').mockRejectedValue(new ApiError(500, 'boom'));
    const asked = opened(Message.AskedConfirm({ kind: 'app', id: app.id }));
    shows(given(asked), sceneExpect(role('alertdialog', { name: 'Disconnect this app?' })).toContainText('Claude Desktop'));
    const confirmed = run(asked, Message.ConfirmedConfirm());
    const { message } = await runCommand(DisconnectApp({ id: app.id, locale: 'en' }));
    expect(tokens(run(confirmed.model, message).model).confirm).toEqual({ kind: 'app', id: app.id, pending: false });
  });

  it('Copy shows the check for 1.5 s and then the copy icon again', async () => {
    vi.useFakeTimers();
    const copied = run(opened(), Message.CopiedText({ what: 'snippet' }));
    expect(tokens(copied.model).copied).toBe('snippet');
    let settled: unknown = null;
    void runCommand(only(copied.commands, 'SidebarWaitCopiedClear')[0]!).then(result => { settled = result.message; });
    await vi.advanceTimersByTimeAsync(1499);
    expect(settled).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toEqual(Message.CopiedCleared({ what: 'snippet' }));
    expect(tokens(run(copied.model, Message.CopiedCleared({ what: 'snippet' })).model).copied).toBeNull();
  });

  it('a clipboard that refuses changes nothing', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    const before = opened();
    const { message } = await runCommand(CopyRevealed({ what: 'snippet', tab: 'claude-code', reveal: false }));
    expect(message).toEqual(Message.EffectFinished());
    expect(run(before, message).model).toEqual(before);
  });
});
