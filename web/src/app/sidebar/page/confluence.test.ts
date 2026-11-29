// @vitest-environment jsdom
// FD-53 to FD-57 (docs/foldkit/shell-parity-failures-5.md): Confluence credentials and Confluence import.
import { expect as sceneExpect, given, role, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import { ConfluenceCredential } from './accountSchemas';
import { CONFLUENCE_TOKEN_INPUT, LoadConfluenceCredentials, PollImportJob, StartConfluenceImport } from './confluenceCommand';
import { shows, names, only, run, runCommand, start, text, useEnglish } from './dialogs.steps';
import { Message } from './message';
import { type Model } from './model';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); document.body.replaceChildren(); });

type Credential = typeof ConfluenceCredential.Type;

const SAVED: Credential = { id: 'cred-1', host: 'wiki.example.com', kind: 'cloud', label: 'Team wiki', email: 'ivan@example.com', createdAt: '2026-10-01T09:00:00.000Z' };

const PAGE = 'https://wiki.example.com/wiki/spaces/DOCS/pages/123/Runbook';

const dialog = (model: Model) => (model.dialog?._tag === 'ConfluenceImport' ? model.dialog : (() => { throw new Error('Confluence import is not open'); })());

const importing = (...more: Parameters<typeof run>[1][]) =>
  run(start(), Message.PickedItem({ item: 'user:import' }), Message.LoadedConfluenceCredentials({ credentials: [SAVED] }), ...more);

const typed = (url: string) => [Message.EditedConfluenceField({ field: 'pageUrl', value: url })] as const;

const DIALOG = selector('dialog');

describe('FD-53 the credential list', () => {
  const listed = (credentials: Credential[] | null, ...more: Parameters<typeof run>[1][]) => run(start(), Message.PickedItem({ item: 'user:confluence' }), Message.LoadedConfluenceCredentials({ credentials }), ...more).model;

  it('shows kind, host, email and date for each credential', () => {
    shows(given(listed([SAVED])), sceneExpect(DIALOG).toContainText('Team wiki'), sceneExpect(DIALOG).toContainText(text('git.confluenceCredentials.kind.cloud')),
      sceneExpect(DIALOG).toContainText('wiki.example.com'), sceneExpect(DIALOG).toContainText('ivan@example.com'));
  });

  it('never holds a token, even when the server sends one', async () => {
    vi.spyOn(api, 'getConfluenceCredentials').mockResolvedValue({ credentials: [{ ...SAVED, token: 'ATATT3xFfGF0_secret_8d41b7e2' }] } as never);
    const { message } = await runCommand(LoadConfluenceCredentials());
    expect(JSON.stringify(message)).not.toContain('ATATT3xFfGF0_secret');
    expect(JSON.stringify(run(listed([]), message).model)).not.toContain('ATATT3xFfGF0_secret');
  });

  it('Delete asks inline, and a failed list shows the not-live line', () => {
    shows(given(listed([SAVED], Message.AskedConfirm({ kind: 'credential', id: SAVED.id }))), sceneExpect(role('alertdialog', { name: text('git.confluenceCredentials.deleteConfirmTitle') })).toExist());
    shows(given(listed(null)), sceneExpect(DIALOG).toContainText(text('git.confluenceCredentials.notLive')));
  });
});

describe('FD-54 opening the import', () => {
  it('starts with the current space as the target', () => {
    const opened = importing().model;
    expect(dialog(opened)).toMatchObject({ target: 'existing', existingSpace: 'one' });
    expect(names(run(start(), Message.PickedItem({ item: 'user:import' })).commands)).toContain('SidebarLoadCopyTree');
  });

  it('a saved credential for the typed host collapses the fields, and another host is ignored', () => {
    shows(given(importing(...typed(PAGE)).model), sceneExpect(selector(`#${CONFLUENCE_TOKEN_INPUT}`)).not.toExist(), sceneExpect(DIALOG).toContainText('Team wiki'));
    shows(given(importing(...typed('https://other.example.org/wiki/pages/9')).model), sceneExpect(selector(`#${CONFLUENCE_TOKEN_INPUT}`)).toExist());
  });

  it('Enter another brings the fields back', () => {
    shows(given(importing(...typed(PAGE), Message.UsedManualCredential()).model), sceneExpect(selector(`#${CONFLUENCE_TOKEN_INPUT}`)).toExist());
  });
});

describe('FD-55 refusing a start', () => {
  const send = (...more: Parameters<typeof run>[1][]) => importing(Message.PickedConfluenceTarget({ target: 'existing' }), ...more, Message.SubmittedConfluenceImport());

  const refused = (result: ReturnType<typeof importing>, key: string) => {
    expect(only(result.commands, 'SidebarStartConfluenceImport')).toEqual([]);
    expect(dialog(result.model)).toMatchObject({ error: text(key), pending: false });
  };

  it('an empty URL says so', () => refused(send(), 'import.errors.requiredUrl'));
  it('a missing token says so', () => refused(send(...typed('https://other.example.org/wiki/pages/9')), 'import.errors.required'));
  it('a basic login without an email says so', () => refused(send(...typed('https://other.example.org/wiki/pages/9'), Message.PickedAuthKind({ kind: 'basic' }), Message.TypedConfluenceToken({ filled: true })), 'import.errors.required'));
  it('a new space without a name says so', () => refused(send(...typed(PAGE), Message.PickedConfluenceTarget({ target: 'new' })), 'import.errors.spaceName'));

  it('a matching saved credential sends only its id, and nothing else about the login', async () => {
    const sending = send(...typed(PAGE));
    const [start] = only(sending.commands, 'SidebarStartConfluenceImport');
    expect(start?.args).toMatchObject({ credentialId: 'cred-1', pageUrl: PAGE, targetSpace: 'one' });
    vi.spyOn(api, 'startConfluenceImport').mockResolvedValue({ id: 'job-1' } as never);
    await runCommand(start!);
    expect(api.startConfluenceImport).toHaveBeenCalledWith({ pageUrl: PAGE, targetPath: '', includeChildren: true, targetSpace: 'one', credentialId: 'cred-1' });
  });

  it('a typed token goes from its input to the request, with the save flag', async () => {
    vi.spyOn(api, 'startConfluenceImport').mockResolvedValue({ id: 'job-1' } as never);
    const input = document.createElement('input');
    input.id = CONFLUENCE_TOKEN_INPUT;
    input.value = ' ATATT3xFfGF0_typed ';
    document.body.append(input);
    await runCommand(StartConfluenceImport({ pageUrl: PAGE, credentialId: null, authKind: 'pat', email: '', save: true, targetSpace: 'one', targetPath: '', includeChildren: true, locale: 'en' }));
    expect(api.startConfluenceImport).toHaveBeenCalledWith(expect.objectContaining({ auth: { kind: 'pat', token: 'ATATT3xFfGF0_typed' }, save: true }));
  });
});

describe('FD-54 FD-55 manual credentials and targets', () => {
  it('a login with an email and the save box off sends the typed token as basic auth, with save off', async () => {
    vi.spyOn(api, 'startConfluenceImport').mockResolvedValue({ id: 'job-1' } as never);
    const input = document.createElement('input');
    input.id = CONFLUENCE_TOKEN_INPUT;
    input.value = 'ATATT3xFfGF0_basic';
    document.body.append(input);

    const sending = importing(...typed('https://other.example.org/wiki/pages/9'), Message.PickedAuthKind({ kind: 'basic' }), Message.EditedConfluenceField({ field: 'email', value: ' ivan@example.com ' }),
      Message.TypedConfluenceToken({ filled: true }), Message.ToggledConfluenceFlag({ flag: 'saveForNextTime' }), Message.SubmittedConfluenceImport());

    await runCommand(only(sending.commands, 'SidebarStartConfluenceImport')[0]!);
    expect(api.startConfluenceImport).toHaveBeenCalledWith(expect.objectContaining({ auth: { kind: 'basic', token: 'ATATT3xFfGF0_basic', email: 'ivan@example.com' }, save: false }));
  });

  it('a credential list that cannot be read still offers manual entry', () => {
    const failed = run(start(), Message.PickedItem({ item: 'user:import' }), Message.LoadedConfluenceCredentials({ credentials: null }), ...typed(PAGE));
    shows(given(failed.model), sceneExpect(selector(`#${CONFLUENCE_TOKEN_INPUT}`)).toExist());
  });

  it('a new space starts with an empty name, and a picked page sends its own directory', () => {
    expect(dialog(importing(Message.PickedConfluenceTarget({ target: 'new' })).model)).toMatchObject({ newSpaceName: '' });
    const picked = importing(...typed(PAGE), Message.PickedConfluencePath({ path: 'guides/runbooks' }), Message.SubmittedConfluenceImport());
    expect(only(picked.commands, 'SidebarStartConfluenceImport')[0]?.args).toMatchObject({ targetSpace: 'one', targetPath: 'guides/runbooks' });
  });
});

describe('FD-56 polling the job', () => {
  const started = () => importing(...typed(PAGE), Message.SubmittedConfluenceImport(), Message.ConfluenceImportStarted({ id: 'job-1', text: null }));
  const job = (status: 'running' | 'done' | 'error', more = {}) => ({ id: 'job-1', status, total: 4, done: status === 'done' ? 4 : 1, currentTitle: null, error: null, targetSpace: 'one', ...more });
  const polls = (result: { commands: ReadonlyArray<{ name: string; args?: unknown }> }) => only(result.commands, 'SidebarPollImportJob').map(command => command.args);

  it('the first read is at once and every answer asks for the next one after a wait', () => {
    expect(polls(started())).toEqual([{ id: 'job-1', wait: false }]);
    expect(polls(run(started().model, Message.PolledImportJob({ id: 'job-1', job: job('running') })))).toEqual([{ id: 'job-1', wait: true }]);
  });

  it('a failed read repeats', () => {
    expect(polls(run(started().model, Message.PolledImportJob({ id: 'job-1', job: null })))).toEqual([{ id: 'job-1', wait: true }]);
  });

  it.each(['done', 'error'] as const)('a %s job stops the polling', status => {
    expect(polls(run(started().model, Message.PolledImportJob({ id: 'job-1', job: job(status) })))).toEqual([]);
  });

  it('closing the dialog stops it, and the answer of an old job is ignored', () => {
    const closed = run(started().model, Message.ClosedDialog()).model;
    expect(polls(run(closed, Message.PolledImportJob({ id: 'job-1', job: job('running') })))).toEqual([]);
    const result = run(started().model, Message.PolledImportJob({ id: 'job-0', job: job('done') }));
    expect(polls(result)).toEqual([]);
    expect(dialog(result.model).job).toBeNull();
  });

  it('a read waits 1 s before it asks again, and not before the first', async () => {
    vi.useFakeTimers();
    vi.spyOn(api, 'getImportJob').mockResolvedValue(job('running') as never);
    let answered = false;
    void runCommand(PollImportJob({ id: 'job-1', wait: true })).then(() => { answered = true; });
    await vi.advanceTimersByTimeAsync(999);
    expect(api.getImportJob).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(api.getImportJob).toHaveBeenCalledTimes(1);
    expect(answered).toBe(true);
    await runCommand(PollImportJob({ id: 'job-1', wait: false }));
    expect(api.getImportJob).toHaveBeenCalledTimes(2);
  });
});

describe('FD-57 the result', () => {
  const finished = (status: 'done' | 'error', more = {}) => importing(...typed(PAGE), Message.SubmittedConfluenceImport(), Message.ConfluenceImportStarted({ id: 'job-1', text: null }),
    Message.PolledImportJob({ id: 'job-1', job: { id: 'job-1', status, total: 4, done: 4, currentTitle: null, error: null, targetSpace: 'one', ...more } }));

  it('a job error with a code shows the human text and the raw text under it', () => {
    shows(given(finished('error', { errorCode: 'unauthorized', error: '401 Unauthorized from wiki.example.com' }).model),
      sceneExpect(DIALOG).toContainText(text('import.errors.confluence.unauthorized')), sceneExpect(DIALOG).toContainText('401 Unauthorized from wiki.example.com'));
  });

  it('a done job offers Open space, which closes the dialog and goes to the space', () => {
    const done = finished('done');
    shows(given(done.model), sceneExpect(role('button', { name: text('import.openSpace') })).toExist());
    const opened = run(done.model, Message.OpenedImportedSpace());
    expect(opened.model.dialog).toBeNull();
    expect(opened.outs).toEqual([{ _tag: 'Navigate', url: '/s/one' }]);
  });
});
