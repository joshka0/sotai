// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
import {
  answer,
  APPEARANCE,
  appearance,
  discardButton,
  file,
  pageReady,
  quiet,
  saveButton,
  saveEnabled,
  SAVE,
  settle,
  siteTitle,
  startSettings,
  tab,
} from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

afterEach(() => {
  vi.restoreAllMocks();
});

const status = () => (discardButton().parentElement!.querySelector('[aria-live="polite"]')!.textContent ?? '').trim();

const editorOf = (name: string) => EditorView.findFromDOM(screen.getByRole('textbox', { name }).closest('.cm-editor') as HTMLElement)!;

const theirs = file('site.json', '{\n  "v": 1,\n  "title": "Acme (edited elsewhere)"\n}\n', 'etag-theirs');

const conflictWith = (...files: ReturnType<typeof file>[]) => ({ error: 'appearance settings changed', ...appearance({ files }) });

const typeTitle = async (text: string) => {
  const user = userEvent.setup();
  await user.type(await siteTitle(), text);

  return user;
};

// SS-80, SS-81
test('SS-80 the save bar says no unsaved changes, then what changed by field label, and Discard drops it', async () => {
  startSettings();
  await pageReady();
  await siteTitle();
  expect(status()).toContain('No unsaved changes');
  expect(saveButton().disabled).toBe(true);
  expect(discardButton().disabled).toBe(true);
  const user = await typeTitle(' Docs');
  await waitFor(() => {
    expect(status()).toBe('1 unsaved change: Site title');
  });
  await user.type(screen.getByLabelText('Tagline'), 'Notes');
  await waitFor(() => {
    expect(status()).toBe('2 unsaved changes: Site title, Tagline');
  });
  expect(saveButton().disabled).toBe(false);
  expect(discardButton().disabled).toBe(false);
  await user.click(discardButton());
  await waitFor(() => {
    expect(status()).toContain('No unsaved changes');
  });
  expect((await siteTitle()).value).toBe('Acme');
  expect((screen.getByLabelText('Tagline') as HTMLInputElement).value).toBe('');
  expect(saveButton().disabled).toBe(true);
});

test('SS-80 a changed file of another tab is named by its path', async () => {
  startSettings({ at: '/s/eng/settings?tab=appearance' });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Site stylesheet (CSS)' });
  editorOf('Site stylesheet (CSS)').dispatch({ changes: { from: 0, insert: '/* x */ ' }, userEvent: 'input.type' });
  await waitFor(() => {
    expect(status()).toBe('1 unsaved change: site.css');
  });
});

// SS-82
test('SS-82 Save sends one write with only the changed files of the tab, each with the etag it started from', async () => {
  const world = startSettings({ at: '/s/eng/settings?tab=pdf' });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Header' });
  editorOf('Header').dispatch({ changes: { from: 0, insert: '<b>{{title}}</b>' }, userEvent: 'input.type' });
  editorOf('Print stylesheet').dispatch({ changes: { from: 0, insert: 'p { margin: 0 }' }, userEvent: 'input.type' });
  await saveEnabled();
  await userEvent.setup().click(saveButton());
  await waitFor(() => {
    expect(world.seen.saves).toHaveLength(1);
  });
  expect([...world.seen.saves[0]!.changes].sort((a, b) => a.file.localeCompare(b.file))).toEqual([
    { file: 'export.css', content: 'p { margin: 0 }', etag: null },
    { file: 'pdf-header.html', content: '<b>{{title}}</b>', etag: null },
  ]);
});

// SS-83, SS-80 saving
test('SS-83 a second Save while one runs sends nothing, and the bar says saving', async () => {
  let release: (response: Response) => void = () => undefined;

  const world = startSettings({
    save: () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  });

  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(status()).toBe('Saving 1 change…');
  });
  expect(saveButton().disabled).toBe(true);
  expect(discardButton().disabled).toBe(true);
  fireEvent.click(saveButton());
  await quiet();
  expect(world.seen.saves).toHaveLength(1);
  release(answer(appearance({}, { 'site.json': file('site.json', '{"v":1,"title":"Acme Docs"}', 'etag-2') })));
  await waitFor(() => {
    expect(status()).toMatch(/^Saved at \d{2}:\d{2}$/);
  });
});

// SS-84
test('SS-84 a field typed into while the save ran keeps its newer draft', async () => {
  let release: (response: Response) => void = () => undefined;

  const world = startSettings({
    save: () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  });

  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(world.seen.saves).toHaveLength(1);
  });
  await user.type(await siteTitle(), '!');
  release(answer(appearance({}, { 'site.json': file('site.json', '{\n  "v": 1,\n  "title": "Acme Docs"\n}\n', 'etag-2') })));
  await waitFor(() => {
    expect(screen.getByRole('tab', { name: 'Site •' })).toBeTruthy();
  });
  expect((await siteTitle()).value).toBe('Acme Docs!');
  expect(status()).toBe('1 unsaved change: Site title');
});

test('SS-84 an answer that is not the full state is followed by one read, and the saved text shows', async () => {
  const stored = { value: appearance() };

  const world = startSettings({
    state: stored.value,
    save: () => {
      stored.value = appearance({}, { 'site.json': file('site.json', '{"v":1,"title":"Acme Docs"}\n', 'etag-2') });

      return answer({ ok: true });
    },
    handlers: { [APPEARANCE]: () => answer(stored.value) },
  });

  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(status()).toMatch(/^Saved at/);
  });
  expect(world.count(APPEARANCE)).toBe(2);
  expect((await siteTitle()).value).toBe('Acme Docs');
  expect(saveButton().disabled).toBe(true);
});

// SS-85
test('SS-85 a failed save shows why with the draft kept, the button reads Try again, and a new save sends again', async () => {
  let fail = true;

  const world = startSettings({
    save: () =>
      fail
        ? answer({ error: 'repository is locked' }, 500)
        : answer(appearance({}, { 'site.json': file('site.json', '{"v":1,"title":"Acme Docs"}\n', 'etag-2') })),
  });

  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(status()).toMatch(/^Not saved\. Your changes are kept\. .*repository is locked.*$/);
  });
  expect(saveButton().textContent).toBe('Try again');
  expect(saveButton().disabled).toBe(false);
  expect((await siteTitle()).value).toBe('Acme Docs');
  fail = false;
  await user.click(saveButton());
  await waitFor(() => {
    expect(world.seen.saves).toHaveLength(2);
  });
  expect(world.seen.saves[1]).toEqual(world.seen.saves[0]);
  await waitFor(() => {
    expect(status()).toMatch(/^Saved at/);
  });
  expect(saveButton().textContent).toBe('Save');
});

// SS-91
test('SS-91 the saved time belongs to its tab and does not show on another', async () => {
  startSettings({ save: () => answer(appearance({}, { 'site.json': file('site.json', '{"v":1,"title":"Acme Docs"}\n', 'etag-2') })) });
  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(status()).toMatch(/^Saved at/);
  });
  await user.click(tab('PDF'));
  await screen.findByRole('textbox', { name: 'Header' });
  await waitFor(() => {
    expect(status()).toContain('No unsaved changes');
  });
  await user.click(tab('Site'));
  await waitFor(() => {
    expect(status()).toMatch(/^Saved at/);
  });
});

// The 24-hour clock of the old SaveBar test.
test.each([
  [new Date(2026, 9, 16, 15, 7), 'Saved at 15:07'],
  [new Date(2026, 9, 16, 9, 5), 'Saved at 09:05'],
])('SS-80 the save time is on a 24-hour clock under English (%s)', async (at, text) => {
  startSettings({ save: () => answer(appearance({}, { 'site.json': file('site.json', '{"v":1,"title":"Acme Docs"}\n', 'etag-2') })) });
  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  const real = Date.now.bind(Date);
  vi.spyOn(Date, 'now').mockImplementation(() => at.getTime() + (real() % 1000));
  await user.click(saveButton());
  await waitFor(() => {
    expect(status()).toBe(text);
  });
  expect(document.body.textContent).not.toMatch(/\b(AM|PM)\b/);
});

// SS-86
test('SS-86 a 409 shows Changed elsewhere with the repository path, keeps every draft, and Show diff lists both versions', async () => {
  const world = startSettings({ save: () => answer(conflictWith(theirs), 409) });
  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  await user.click(saveButton());
  const alert = await screen.findByRole('alert');
  expect(within(alert).getByText('Changed elsewhere')).toBeTruthy();
  expect(within(alert).getByText(/docs\/\.sotai\/site\.json changed after you opened this page\. Your draft is kept\./)).toBeTruthy();
  expect((await siteTitle()).value).toBe('Acme Docs');
  expect(world.seen.saves).toHaveLength(1);
  const toggle = within(alert).getByRole('button', { name: 'Show diff' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await user.click(toggle);
  const diff = await within(alert).findByLabelText('Differences');
  expect(diff.textContent).toContain('"title": "Acme (edited elsewhere)"');
  expect(diff.textContent).toContain('"title": "Acme Docs"');
  expect(within(alert).getByRole('button', { name: 'Hide diff' }).getAttribute('aria-expanded')).toBe('true');
  await user.click(within(alert).getByRole('button', { name: 'Hide diff' }));
  await waitFor(() => {
    expect(within(alert).queryByLabelText('Differences')).toBeNull();
  });
});

test('SS-86 a 409 with no files in its body names every changed file, and its diff says the saved version is not here', async () => {
  startSettings({ at: '/s/eng/settings?tab=pdf', save: () => answer({ error: 'appearance settings changed' }, 409) });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Header' });
  editorOf('Header').dispatch({ changes: { from: 0, insert: 'h' }, userEvent: 'input.type' });
  editorOf('Footer').dispatch({ changes: { from: 0, insert: 'f' }, userEvent: 'input.type' });
  await saveEnabled();
  const user = userEvent.setup();
  await user.click(saveButton());
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('docs/.sotai/pdf-header.html, docs/.sotai/pdf-footer.html changed after you opened this page.');
  await user.click(within(alert).getByRole('button', { name: 'Show diff' }));
  expect((await within(alert).findAllByText('The saved version is not available here. Use Reload.')).length).toBe(2);
});

// SS-88
test('SS-88 Reload takes the repository version of the conflicting file and keeps the drafts of other files', async () => {
  const world = startSettings({ save: () => answer(conflictWith(theirs), 409) });
  await pageReady();
  const user = await typeTitle(' Docs');
  await user.type(screen.getByLabelText('Tagline'), 'Notes');
  await saveEnabled();
  await user.click(saveButton());
  const alert = await screen.findByRole('alert');
  await user.click(within(alert).getByRole('button', { name: 'Reload' }));
  await waitFor(() => {
    expect(screen.queryByRole('alert')).toBeNull();
  });
  expect((await siteTitle()).value).toBe('Acme (edited elsewhere)');
  expect(world.seen.saves).toHaveLength(1);
});

test('SS-88 a failed Reload shows the load failed toast and keeps the alert', async () => {
  let reads = 0;
  startSettings({
    save: () => answer({ error: 'appearance settings changed' }, 409),
    handlers: { [APPEARANCE]: () => (++reads === 1 ? answer(appearance()) : answer({ error: 'down' }, 500)) },
  });
  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  await user.click(saveButton());
  const alert = (await screen.findByText('Changed elsewhere')).closest('[role="alert"]') as HTMLElement;
  await user.click(within(alert).getByRole('button', { name: 'Reload' }));
  expect(await screen.findByText(/Could not load the settings|down/)).toBeTruthy();
  expect(screen.getByText('Changed elsewhere')).toBeTruthy();
  expect((await siteTitle()).value).toBe('Acme Docs');
});

// SS-89
test('SS-89 Keep mine writes nothing, and the next Save carries the repository etag so it overwrites', async () => {
  let conflict = true;

  const world = startSettings({
    save: () =>
      conflict ? answer(conflictWith(theirs), 409) : answer(appearance({}, { 'site.json': file('site.json', '{"v":1,"title":"Acme Docs"}\n', 'etag-3') })),
  });

  await pageReady();
  const user = await typeTitle(' Docs');
  await saveEnabled();
  await user.click(saveButton());
  const alert = await screen.findByRole('alert');
  await user.click(within(alert).getByRole('button', { name: 'Keep mine' }));
  await waitFor(() => {
    expect(screen.queryByRole('alert')).toBeNull();
  });
  expect(world.seen.saves).toHaveLength(1);
  expect((await siteTitle()).value).toBe('Acme Docs');
  conflict = false;
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(world.seen.saves).toHaveLength(2);
  });
  expect(world.seen.saves[1]!.changes[0]).toMatchObject({ file: 'site.json', etag: 'etag-theirs' });
  expect(JSON.parse(world.seen.saves[1]!.changes[0]!.content)).toMatchObject({ title: 'Acme Docs' });
});

// SS-90
test('SS-90 closing the tab with unsaved drafts asks first, and with none it does not', async () => {
  startSettings();
  await pageReady();

  const ask = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);

    return event.defaultPrevented;
  };

  await siteTitle();
  await settle();
  expect(ask()).toBe(false);
  const user = await typeTitle(' Docs');
  await waitFor(() => {
    expect(ask()).toBe(true);
  });
  await user.click(discardButton());
  await waitFor(() => {
    expect(ask()).toBe(false);
  });
});
