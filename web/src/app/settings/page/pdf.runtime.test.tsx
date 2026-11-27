// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
import { HOME, ago, answerOf, folder, page, rootOf } from '../../spaceHome/page/world.steps';
import { answer, appearance, pageReady, quiet, saveButton, SAVE, settle, startSettings, TREE } from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const PDF = '/s/eng/settings?tab=pdf';

const editorOf = (name: string) => EditorView.findFromDOM(screen.getByRole('textbox', { name }).closest('.cm-editor') as HTMLElement)!;

const testPdf = () => screen.findByRole('button', { name: 'Test PDF' }) as Promise<HTMLButtonElement>;

const type = (name: string, text: string) => editorOf(name).dispatch({ changes: { from: 0, insert: text }, userEvent: 'input.type' });

/** `window.open` as a browser does it: a blank tab that the page later points at the PDF, or closes. */
let tabs: Array<{ url: string; href: string | null; closed: boolean }> = [];

const realOpen = window.open;

beforeEach(() => {
  tabs = [];
  vi.stubGlobal('open', vi.fn((url?: string) => {
    const opened = { url: url ?? '', href: null as string | null, closed: false };
    tabs.push(opened);

    return { location: { set href(value: string) { opened.href = value; } }, close: () => { opened.closed = true; } };
  }));
});

// Not `unstubAllGlobals`: the world's own stubs (matchMedia) must stay until its app is disposed.
afterEach(() => { vi.stubGlobal('open', realOpen); });

// SS-60, SS-61: the chips write into their own editor, at the caret.
test('SS-61 a placeholder chip inserts its text at the caret of its own editor, replacing a selection, and leaves the other editor alone', async () => {
  const world = startSettings({ at: PDF });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Header' });
  const user = userEvent.setup();
  type('Header', 'Page of ');
  editorOf('Header').dispatch({ selection: { anchor: 0, head: 4 } });
  await user.click(screen.getByRole('group', { name: 'Header: placeholders' }).querySelector('button')!);
  await waitFor(() => { expect(editorOf('Header').state.doc.toString()).not.toContain('Page'); });
  const header = editorOf('Header');
  const chip = screen.getByRole('group', { name: 'Header: placeholders' }).querySelector('button')!.textContent!;
  expect(header.state.doc.toString()).toBe(`${chip} of `);
  expect(header.state.selection.main.head).toBe(chip.length);
  expect(editorOf('Footer').state.doc.toString()).toBe('');
  await saveButton();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => { expect(world.seen.saves).toHaveLength(1); });
  expect(world.seen.saves[0]!.changes).toEqual([{ file: 'pdf-header.html', content: `${chip} of `, etag: null }]);
});

// SS-62
test('SS-62 Upload logo uploads the file and inserts an img tag with its name at the caret of that editor', async () => {
  const uploads: Array<{ url: string; type: string | null }> = [];
  startSettings({ at: PDF, handlers: { 'POST /api/spaces/eng/appearance/assets': (url, init) => {
    uploads.push({ url: url.search, type: new Headers(init?.headers).get('content-type') });

    return answerOf({ name: 'brand-mark.png', size: 12, url: '/api/public/spaces/eng/site-assets/brand-mark.png' }, 201);
  } } });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Footer' });
  const user = userEvent.setup();
  type('Footer', '<i></i>');
  editorOf('Footer').dispatch({ selection: { anchor: 3 } });
  await user.click(screen.getByRole('group', { name: 'Footer: placeholders' }).querySelectorAll('button')[screen.getByRole('group', { name: 'Footer: placeholders' }).querySelectorAll('button').length - 1]!);
  const input = document.getElementById('settings-asset-input') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['png-bytes'], 'Brand Mark.PNG', { type: 'image/png' })] } });
  await waitFor(() => { expect(uploads).toHaveLength(1); });
  expect(uploads[0]).toEqual({ url: '?name=brand-mark.png', type: 'image/png' });
  await waitFor(() => { expect(editorOf('Footer').state.doc.toString()).toBe('<i><img src="brand-mark.png" style="height:24px"></i>'); });
  expect(editorOf('Header').state.doc.toString()).toBe('');
});

// SS-63: the PDF of the home page, saved first when there are unsaved PDF drafts.
test('SS-63 Test PDF with no changes opens the PDF of the home page in a new tab and saves nothing', async () => {
  const world = startSettings({ at: PDF });
  await pageReady();
  await userEvent.setup().click(await testPdf());
  await waitFor(() => { expect(tabs).toHaveLength(1); });
  expect(tabs[0]).toMatchObject({ url: '/api/pages/home/export.pdf', closed: false });
  expect(world.seen.saves).toEqual([]);
});

test('SS-63 Test PDF with unsaved PDF drafts saves first, then points a tab opened at the press to the PDF', async () => {
  let release: (response: Response) => void = () => undefined;
  const world = startSettings({ at: PDF, save: () => new Promise<Response>(resolve => { release = resolve; }) });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Header' });
  type('Header', '<b>x</b>');
  const button = await testPdf();
  await userEvent.setup().click(button);
  await waitFor(() => { expect(world.seen.saves).toHaveLength(1); });
  expect(tabs).toEqual([{ url: '', href: null, closed: false }]);
  release(answer(appearance({}, { 'pdf-header.html': { ...appearance().files[3]!, content: '<b>x</b>', etag: 'etag-new', exists: true } })));
  await waitFor(() => { expect(tabs[0]!.href).toBe('/api/pages/home/export.pdf'); });
  expect(tabs[0]!.closed).toBe(false);
  expect(tabs).toHaveLength(1);
});

test.each([
  ['a refused save', () => answer({ error: 'repository is locked' }, 500)],
  ['a conflicting save', () => answer({ error: 'appearance settings changed' }, 409)],
])('SS-63 %s opens no PDF and closes the tab it opened', async (_name, reply) => {
  const world = startSettings({ at: PDF, save: reply });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Header' });
  type('Header', '<b>x</b>');
  await userEvent.setup().click(await testPdf());
  await waitFor(() => { expect(world.seen.saves).toHaveLength(1); });
  await waitFor(() => { expect(tabs[0]?.closed).toBe(true); });
  expect(tabs[0]!.href).toBeNull();
  expect(tabs).toHaveLength(1);
});

// SS-83: the same single save.
test('SS-83 Test PDF is off while a save runs, and presses on it send no second save', async () => {
  let release: (response: Response) => void = () => undefined;
  const world = startSettings({ at: PDF, save: () => new Promise<Response>(resolve => { release = resolve; }) });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Header' });
  type('Header', '<b>x</b>');
  const user = userEvent.setup();
  await user.click(await testPdf());
  await waitFor(() => { expect(world.seen.saves).toHaveLength(1); });
  await settle();
  expect((await testPdf()).disabled).toBe(true);
  fireEvent.click(await testPdf());
  await quiet();
  expect(world.seen.saves).toHaveLength(1);
  expect(tabs).toHaveLength(1);
  release(answer({ error: 'no' }, 500));
  await waitFor(() => { expect(tabs[0]?.closed).toBe(true); });
});

// SS-64, SS-66
test('SS-64 Test PDF in a space with no pages shows the no pages toast and opens nothing', async () => {
  startSettings({ at: PDF, handlers: { [TREE]: () => answerOf({ tree: rootOf([folder('empty', 'Empty', [])]) }) } });
  await pageReady();
  await userEvent.setup().click(await testPdf());
  expect(await screen.findByText('The space has no pages to print yet.')).toBeTruthy();
  expect(tabs).toEqual([]);
});

test('SS-64 Test PDF is off while the tree loads', async () => {
  let release: (response: Response) => void = () => undefined;
  startSettings({ at: PDF, handlers: { [TREE]: () => new Promise<Response>(resolve => { release = resolve; }) } });
  await pageReady();
  expect((await testPdf()).disabled).toBe(true);
  release(answerOf({ tree: rootOf([HOME()]) }));
  await waitFor(() => { expect((screen.getByRole('button', { name: 'Test PDF' }) as HTMLButtonElement).disabled).toBe(false); });
});

test('SS-66 without a root page the PDF is of the first document in the tree, folders searched in order', async () => {
  startSettings({ at: PDF, handlers: { [TREE]: () => answerOf({ tree: rootOf([folder('a', 'A', [page('deep', 'a/deep.md', 'Deep page', ago(3))]), page('later', 'later.md', 'Later', ago(2))]) }) } });
  await pageReady();
  await userEvent.setup().click(await testPdf());
  await waitFor(() => { expect(tabs).toHaveLength(1); });
  expect(tabs[0]!.url).toBe('/api/pages/deep/export.pdf');
});
