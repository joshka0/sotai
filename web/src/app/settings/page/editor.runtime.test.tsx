// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
import { answer, appearance, file, pageReady, saveButton, startSettings } from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const APPEARANCE_TAB = '/s/eng/settings?tab=appearance';

const css = () => EditorView.findFromDOM(screen.getByRole('textbox', { name: 'Site stylesheet (CSS)' }).closest('.cm-editor') as HTMLElement)!;

const status = () => (screen.getByRole('button', { name: 'Discard' }).parentElement!.querySelector('[aria-live="polite"]')!.textContent ?? '').trim();

// SS-50
test('SS-50 the stylesheet editor shows the stored text with line numbers, and Tab moves focus on instead of trapping it', async () => {
  startSettings({ at: APPEARANCE_TAB, state: appearance({}, { 'site.css': file('site.css', 'body { color: red }\n.a { margin: 0 }') }) });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Site stylesheet (CSS)' });
  expect(css().state.doc.toString()).toBe('body { color: red }\n.a { margin: 0 }');
  expect(document.querySelector('.cm-lineNumbers')).toBeTruthy();
  const user = userEvent.setup();
  await user.click(screen.getByRole('textbox', { name: 'Site stylesheet (CSS)' }));
  await user.tab();
  expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'Site stylesheet (CSS)' }));
  expect(css().state.doc.toString()).toBe('body { color: red }\n.a { margin: 0 }');
  expect(status()).toBe('No unsaved changes');
});

// SS-51: the repository's version after a conflict shows in the editor and is not sent back as a draft.
test('SS-51 Reload after a conflict puts the repository stylesheet in the editor, and it counts as no change', async () => {
  const theirs = file('site.css', '.theirs { color: blue }', 'etag-theirs');
  const world = startSettings({ at: APPEARANCE_TAB, save: () => answer({ error: 'appearance settings changed', ...appearance({}, { 'site.css': theirs }) }, 409) });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Site stylesheet (CSS)' });
  css().dispatch({ changes: { from: 0, insert: '/* mine */ ' }, userEvent: 'input.type' });
  await waitFor(() => { expect(saveButton().disabled).toBe(false); });
  const user = userEvent.setup();
  await user.click(saveButton());
  const alert = (await screen.findByText('Changed elsewhere')).closest('[role="alert"]') as HTMLElement;
  expect(css().state.doc.toString()).toContain('/* mine */');
  await user.click(within(alert).getByRole('button', { name: 'Reload' }));
  await waitFor(() => { expect(css().state.doc.toString()).toBe('.theirs { color: blue }'); });
  await waitFor(() => { expect(status()).toBe('No unsaved changes'); });
  expect(world.seen.saves).toHaveLength(1);
  expect(saveButton().disabled).toBe(true);
});

test('SS-51 Discard puts the stored stylesheet back in the editor', async () => {
  startSettings({ at: APPEARANCE_TAB });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Site stylesheet (CSS)' });
  css().dispatch({ changes: { from: 0, insert: '/* mine */ ' }, userEvent: 'input.type' });
  await waitFor(() => { expect(status()).toBe('1 unsaved change: site.css'); });
  await userEvent.setup().click(screen.getByRole('button', { name: 'Discard' }));
  await waitFor(() => { expect(css().state.doc.toString()).toBe('body { color: red }'); });
  await waitFor(() => { expect(status()).toBe('No unsaved changes'); });
});

// SS-52: what the sanitizer would drop is shown while typing.
test('SS-52 a draft with an @import shows the sanitizer warning in a status list, and clean CSS shows none', async () => {
  startSettings({ at: APPEARANCE_TAB });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Site stylesheet (CSS)' });
  expect(screen.queryByText('These parts will not be applied as written:')).toBeNull();
  css().dispatch({ changes: { from: 0, insert: '@import url("https://evil.example/x.css");\n' }, userEvent: 'input.type' });
  const box = (await screen.findByText('These parts will not be applied as written:')).closest('[role="status"]') as HTMLElement;
  expect(within(box).getAllByRole('listitem').length).toBeGreaterThan(0);
  expect(box.textContent).toMatch(/@import/);
  css().dispatch({ changes: { from: 0, to: css().state.doc.length, insert: 'body { color: red }' }, userEvent: 'input.type' });
  await waitFor(() => { expect(screen.queryByText('These parts will not be applied as written:')).toBeNull(); });
});
