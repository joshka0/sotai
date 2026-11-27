// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
import { pageReady, quiet, settle, siteTitle, startSettings, tab, TREE } from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const editorOf = (name: string) => EditorView.findFromDOM(screen.getByRole('textbox', { name }).closest('.cm-editor') as HTMLElement)!;

const selected = () => screen.getAllByRole('tab').filter(item => item.getAttribute('aria-selected') === 'true').map(item => item.textContent?.replace(' •', ''));

// SS-20: the address picks the tab; anything else is Site.
test.each([
  ['?tab=pdf', 'PDF', () => screen.findByRole('textbox', { name: 'Header' })],
  ['?tab=appearance', 'Site appearance', () => screen.findByRole('textbox', { name: 'Site stylesheet (CSS)' })],
  ['?tab=site', 'Site', () => screen.findByLabelText('Site title')],
  ['', 'Site', () => screen.findByLabelText('Site title')],
  ['?tab=nonsense', 'Site', () => screen.findByLabelText('Site title')],
  ['?tab=PDF', 'Site', () => screen.findByLabelText('Site title')],
])('SS-20 the address %s selects the tab %s', async (search, name, shown) => {
  startSettings({ at: `/s/eng/settings${search}` });
  await pageReady();
  expect(await shown()).toBeTruthy();
  expect(selected()).toEqual([name]);
});

// SS-21: selecting is an address change that keeps the rest of the query, and Back undoes it.
test('SS-21 selecting a tab sets tab in the address, keeps the other query keys, and Back and Forward follow it', async () => {
  startSettings({ at: '/s/eng/settings?keep=1' });
  await pageReady();
  await userEvent.setup().click(tab('PDF'));
  await waitFor(() => { expect(new URLSearchParams(window.location.search).get('tab')).toBe('pdf'); });
  expect(new URLSearchParams(window.location.search).get('keep')).toBe('1');
  expect(await screen.findByRole('textbox', { name: 'Header' })).toBeTruthy();
  window.history.back();
  expect(await screen.findByLabelText('Site title')).toBeTruthy();
  expect(selected()).toEqual(['Site']);
  expect(new URLSearchParams(window.location.search).get('tab')).toBeNull();
  window.history.forward();
  expect(await screen.findByRole('textbox', { name: 'Header' })).toBeTruthy();
  expect(selected()).toEqual(['PDF']);
});

// SS-22
test('SS-22 the arrow keys move between the tabs and the selected one says so', async () => {
  startSettings();
  await pageReady();
  const user = userEvent.setup();
  tab('Site').focus();
  await user.keyboard('{ArrowRight}');
  await waitFor(() => { expect(selected()).toEqual(['Site appearance']); });
  await user.keyboard('{ArrowRight}');
  await waitFor(() => { expect(selected()).toEqual(['PDF']); });
  await user.keyboard('{ArrowLeft}');
  await waitFor(() => { expect(selected()).toEqual(['Site appearance']); });
  expect(await screen.findByRole('textbox', { name: 'Site stylesheet (CSS)' })).toBeTruthy();
});

// SS-23, SS-24
test('SS-23 a tab with unsaved edits shows the bullet, and drafts survive moving between tabs', async () => {
  startSettings();
  await pageReady();
  const user = userEvent.setup();
  await user.type(await siteTitle(), ' Docs');
  await waitFor(() => { expect(screen.getByRole('tab', { name: 'Site •' })).toBeTruthy(); });
  expect(screen.getByRole('tab', { name: 'PDF' })).toBeTruthy();
  await user.click(tab('PDF'));
  const header = await screen.findByRole('textbox', { name: 'Header' });
  expect(header).toBeTruthy();
  editorOf('Header').dispatch({ changes: { from: 0, insert: '<b>{{title}}</b>' }, userEvent: 'input.type' });
  await waitFor(() => { expect(screen.getByRole('tab', { name: 'PDF •' })).toBeTruthy(); });
  expect(screen.getByRole('tab', { name: 'Site •' })).toBeTruthy();
  await user.click(tab('Site'));
  expect(((await siteTitle()).value)).toBe('Acme Docs');
  await user.click(tab('PDF'));
  await screen.findByRole('textbox', { name: 'Header' });
  expect(editorOf('Header').state.doc.toString()).toBe('<b>{{title}}</b>');
});

// SS-15: the tree is the sidebar's; the page reads the same cached answer.
test('SS-15 the PDF tab and the sidebar ask for the tree once between them', async () => {
  const world = startSettings({ at: '/s/eng/settings?tab=pdf' });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Header' });
  await quiet();
  expect(world.count(TREE)).toBe(1);
});

test('SS-24 a refetch of the files that touches no draft keeps the editor text', async () => {
  startSettings();
  await pageReady();
  const user = userEvent.setup();
  await user.type(await siteTitle(), ' Docs');
  fireEvent.focus(window);
  window.dispatchEvent(new Event('focus'));
  await settle();
  expect((await siteTitle()).value).toBe('Acme Docs');
});
