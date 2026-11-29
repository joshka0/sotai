// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { appearance, file, pageReady, publication, quiet, saveButton, saveEnabled, settle, siteTitle, startSettings } from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const site = (value: unknown) => appearance({}, { 'site.json': file('site.json', typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n') });

const seo = async () => {
  await pageReady();

  return within(await screen.findByRole('region', { name: 'Search and sharing' }));
};

const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

const select = (label: string) => screen.getByLabelText<HTMLSelectElement>(label);

const FULL = {
  v: 1,
  title: 'Acme Docs',
  tagline: 'Plans and notes',
  description: 'Everything the Acme team writes down.',
  lang: 'uk',
  ogImage: 'logo.png',
  favicon: 'old-icon.png',
  'x-custom': { keep: true },
};

// SS-40
test('SS-40 the fields show the values of site.json, and the title placeholder is the space name', async () => {
  startSettings({ state: site(FULL) });
  await seo();
  expect(input('Site title').value).toBe('Acme Docs');
  expect(input('Tagline').value).toBe('Plans and notes');
  expect(screen.getByLabelText<HTMLTextAreaElement>('Description').value).toBe('Everything the Acme team writes down.');
  expect(select('Language').value).toBe('uk');
  expect(select('Social image').value).toBe('logo.png');
  expect(input('Site title').maxLength).toBe(80);
  expect(input('Tagline').maxLength).toBe(160);
  expect(screen.getByLabelText<HTMLTextAreaElement>('Description').maxLength).toBe(300);
});

test('SS-40 an empty site.json shows the space name as the title placeholder', async () => {
  startSettings({ state: site('') });
  await seo();
  expect(input('Site title').placeholder).toBe('Engineering');
  expect(input('Site title').value).toBe('');
});

// SS-41: one key changes; the rest of the file is the person's.
test('SS-41 an edit changes only its own key and keeps every other key, including ones the page has no field for', async () => {
  const world = startSettings({ state: site(FULL) });
  await seo();
  const user = userEvent.setup();
  await user.clear(input('Tagline'));
  await user.type(input('Site title'), ' 2');
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(world.seen.saves).toHaveLength(1);
  });
  const [change] = world.seen.saves[0]!.changes;
  expect(change!.file).toBe('site.json');
  expect(change!.etag).toBe('etag-site.json');
  const { tagline, ...rest } = FULL;
  expect(tagline).toBeTruthy();
  expect(JSON.parse(change!.content)).toEqual({ ...rest, title: 'Acme Docs 2' });
});

test('SS-41 emptying the last key leaves an empty draft that is saved as no file', async () => {
  const world = startSettings({ state: site({ v: 1, title: 'Acme' }) });
  await seo();
  const user = userEvent.setup();
  await user.clear(input('Site title'));
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(world.seen.saves).toEqual([{ changes: [{ file: 'site.json', content: '', etag: 'etag-site.json' }] }]);
  });
});

// SS-42: a file that is not an object is not touched.
test.each([
  ['not JSON', '{oops'],
  ['an array', '[1, 2]'],
  ['a string', '"title"'],
])('SS-42 a site.json that is %s turns the fields off, says so, and cannot be saved over', async (_name, content) => {
  const world = startSettings({ state: site(content) });
  await seo();
  expect(await screen.findByText(/The saved site settings contain invalid JSON/)).toBeTruthy();

  for (const label of ['Site title', 'Tagline', 'Description', 'Language']) expect(screen.getByLabelText<HTMLInputElement>(label).disabled).toBe(true);
  await userEvent.setup().type(input('Site title'), 'x');
  await settle();
  expect(input('Site title').value).toBe('');
  expect(saveButton().disabled).toBe(true);
  expect(screen.queryByRole('button', { name: 'Upload…' })).toBeNull();
  expect(world.seen.saves).toEqual([]);
});

// SS-43, SS-45
test('SS-43 a bad custom language code marks the field invalid, names it in one alert, and turns Save off', async () => {
  const world = startSettings({ state: site({ v: 1, title: 'Acme' }) });
  await seo();
  const user = userEvent.setup();
  await user.selectOptions(select('Language'), 'Other…');
  const custom = (await screen.findByLabelText<HTMLInputElement>('Language code'));
  await user.type(custom, 'en-GB');
  await saveEnabled();
  expect(custom.getAttribute('aria-invalid')).toBe('false');
  await user.clear(custom);
  await user.type(custom, 'x!');
  await waitFor(() => {
    expect(custom.getAttribute('aria-invalid')).toBe('true');
  });
  expect(screen.getByText('Use a code like en, uk or en-GB.')).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toBe('Some values are not valid: lang.');
  expect(saveButton().disabled).toBe(true);
  await user.clear(custom);
  await user.type(custom, '  uk-UA ');
  await waitFor(() => {
    expect(screen.queryByRole('alert')).toBeNull();
  });
  await saveEnabled();
  await user.click(saveButton());
  await waitFor(() => {
    expect(world.seen.saves).toHaveLength(1);
  });
  expect(JSON.parse(world.seen.saves[0]!.changes[0]!.content)).toEqual({ v: 1, title: 'Acme', lang: 'uk-UA' });
});

test('SS-45 a code outside the known list shows Other with the code in a text input', async () => {
  startSettings({ state: site({ v: 1, lang: 'pt-BR' }) });
  await seo();
  expect(select('Language').value).toBe('__other__');
  expect(screen.getByLabelText<HTMLInputElement>('Language code').value).toBe('pt-BR');
  const options = Array.from(select('Language').options).map((option) => option.textContent);
  expect(options[0]).toBe('Instance default');
  expect(options.at(-1)).toBe('Other…');
  expect(options.length).toBeGreaterThan(3);
});

// SS-44
test('SS-44 the description counter shows the length and the soft limit, and warns above it', async () => {
  startSettings({ state: site({ v: 1, description: 'short' }) });
  await seo();
  const counter = screen.getByTestId('seo-description-count');
  expect(counter.textContent).toBe('5 / 160');
  expect(counter.closest('p')!.className).not.toContain('text-warning');
  fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'x'.repeat(200) } });
  await waitFor(() => {
    expect(screen.getByTestId('seo-description-count').textContent).toBe('200 / 160');
  });
  expect(screen.getByTestId('seo-description-count').closest('p')!.className).toContain('text-warning');
});

// SS-46
test('SS-46 an image field offers the uploaded files, shows a missing file as such, and has Upload and Remove', async () => {
  startSettings({ state: site(FULL) });
  await seo();
  const favicon = select('Favicon');
  expect(Array.from(favicon.options).map((option) => option.textContent)).toEqual(['None', 'old-icon.png (not in assets)', 'logo.png']);
  expect(favicon.value).toBe('old-icon.png');
  const user = userEvent.setup();
  expect(screen.getAllByRole('button', { name: 'Upload…' }).length).toBeGreaterThanOrEqual(3);
  const removes = screen.getAllByRole('button', { name: 'Remove' });
  expect(removes).toHaveLength(2);
  await user.click(removes[1]!);
  await waitFor(() => {
    expect(select('Favicon').value).toBe('');
  });
  expect(Array.from(select('Favicon').options).map((option) => option.textContent)).toEqual(['None', 'logo.png']);
});

// SS-47, SS-48
test('SS-47 the previews follow the values being edited: title, tagline as description, host, and the chosen images', async () => {
  startSettings({
    state: site({ v: 1, tagline: 'Plans and notes', ogImage: 'logo.png' }),
    publication: publication({ urls: { path: 'https://docs.acme.com/public/eng', subdomain: null, domain: null } }),
  });
  await seo();
  const preview = within(screen.getByTestId('seo-preview'));
  expect(preview.getAllByText('Engineering').length).toBeGreaterThan(0);
  expect(preview.getAllByText('Plans and notes').length).toBeGreaterThan(0);
  expect(preview.getAllByText('docs.acme.com').length).toBeGreaterThan(0);
  expect(screen.getByTestId('seo-preview').querySelector('img')?.getAttribute('src')).toBe('/api/public/spaces/eng/site-assets/logo.png');
  const user = userEvent.setup();
  await user.type(input('Site title'), 'T'.repeat(70));
  fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'd'.repeat(200) } });
  await waitFor(() => {
    expect(within(screen.getByTestId('seo-preview')).queryByText('Plans and notes')).toBeNull();
  });
  expect(within(screen.getByTestId('seo-preview')).getByText('T'.repeat(59) + '…')).toBeTruthy();
  expect(within(screen.getByTestId('seo-preview')).getByText('d'.repeat(159) + '…')).toBeTruthy();
});

test('SS-48 the robots.txt and sitemap.xml links show once the publication loaded, and open in a new tab', async () => {
  startSettings();
  await seo();
  const robots = await screen.findByRole('link', { name: 'robots.txt' });
  const sitemap = screen.getByRole('link', { name: 'sitemap.xml' });
  expect(robots.getAttribute('href')).toBe('https://sotai.example.com/robots.txt');
  expect(sitemap.getAttribute('href')).toBe('https://sotai.example.com/public/eng/sitemap.xml');

  for (const link of [robots, sitemap]) {
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  }
});

// SS-49
test('SS-49 the warnings the server reports for site.json show under the intro', async () => {
  startSettings({
    state: appearance({}, { 'site.json': { ...file('site.json', '{"v":1,"logo":"gone.png"}'), warnings: ['logo: .folio/assets/gone.png does not exist'] } }),
  });
  const section = await seo();
  expect(section.getByText('logo: .folio/assets/gone.png does not exist')).toBeTruthy();
});

test('SS-41 a typed edit does not wait for a redraw to be the saved value', async () => {
  const world = startSettings({ state: site({ v: 1, title: 'Acme' }) });
  await pageReady();
  const user = userEvent.setup();
  await user.type(await siteTitle(), '!!');
  await quiet();
  expect(world.seen.saves).toEqual([]);
  expect(input('Site title').value).toBe('Acme!!');
});
