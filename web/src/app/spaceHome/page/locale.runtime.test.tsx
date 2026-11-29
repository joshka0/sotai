// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { ago, folder, HOME, page, rootOf, useWorld } from './world.steps';
import { loadLanguage } from '../../../i18n/load';
import { type Translate } from '../../errorText';
import russianPanel from '../../i18n/spaceHome/ru.json';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

beforeAll(async () => { await loadLanguage('ru'); });

afterEach(async () => { await i18next.changeLanguage('en'); });

/**
 * The account's language here is Russian: a language the app downloads on demand, and one with the four plural
 * forms (one, few, many, other) that these cases were written for. Expected texts come from the Russian bundle.
 */
const ru: Translate = (key, values) => String(i18next.getFixedT('ru', 'app')(key, values));

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const T0 = '2026-08-20T10:00:00.000Z';

const panelOf = () => screen.findByRole('region', { name: ru('routes.spaceHome.panel.label') });

const pagesTree = (count: number) => rootOf([HOME(ago(7)), ...Array.from({ length: count - 1 }, (_, n) => page(`p${n}`, `p${n}.md`, `Страница ${n}`, ago(300 + n)))]);

test('SH-25 an account in Russian gets the panel, the facts, the dates and the steps in Russian', async () => {
  start({ lang: 'ru', tree: rootOf([HOME(T0), folder('docs', 'Docs', [page('x', 'docs/x.md', 'X', ago(5 * 24 * 60))])]), history: [{ rev: 1, createdAt: T0 }] });
  const panel = await panelOf();
  const updated = ru('routes.spaceHome.panel.updated', { when: '\u0000' }).split('\u0000')[0];
  expect(within(panel).getByText(new RegExp(`^${escaped(ru('routes.spaceHome.panel.pages', { count: 2 }))} · ${escaped(updated)}\\d+ `))).toBeTruthy();
  expect(within(panel).getAllByText(new RegExp(escaped(ru('history.daysAgo', { count: 5 })))).length).toBeGreaterThan(0);
  expect(await within(panel).findByRole('heading', { name: ru('routes.spaceHome.panel.getStarted') })).toBeTruthy();
  expect(within(panel).getByRole('list', { name: ru('routes.spaceHome.panel.stepsLabel') })).toBeTruthy();
  expect(within(panel).getAllByRole('listitem')[0].textContent).toContain(`${ru('routes.spaceHome.panel.steps.editHome.title')}: ${ru('routes.spaceHome.panel.stepTodo')}`);
  expect(within(panel).getByRole('heading', { name: ru('routes.spaceHome.panel.sections') })).toBeTruthy();
  expect(within(panel).getByRole('tree', { name: ru('routes.spaceHome.panel.sectionsLabel') })).toBeTruthy();
  expect(within(panel).getByRole('heading', { name: ru('routes.spaceHome.panel.recent') })).toBeTruthy();
  expect(panel.textContent).not.toMatch(/Get started|Recently updated|Sections|Last updated|\d pages?\b|ago\b|Edit the home page/);
});

// The plural form each count needs in Russian, filled from the bundle by hand rather than by i18next.
test.each([[1, 'one'], [2, 'few'], [5, 'many'], [11, 'many'], [21, 'one']] as const)('SH-25 %i pages use the Russian plural form %s', async (count, form) => {
  const text = russianPanel.routes.spaceHome.panel[`pages_${form}`].replace('{{count}}', String(count));
  start({ lang: 'ru', tree: pagesTree(count) });
  const panel = await panelOf();
  expect(within(panel).getByText(new RegExp(`^${escaped(text)} · `))).toBeTruthy();
});

test('SH-25 the 403 and 404 screens and the tab titles are in Russian', async () => {
  start({ lang: 'ru', resolve: { status: 404 }, tree: { status: 404 } });
  expect(await screen.findByText(ru('routes.spaceHome.notFound', { space: 'eng', interpolation: { escapeValue: false } }))).toBeTruthy();
  await waitFor(() => { expect(document.title).toMatch(new RegExp(`^${escaped(ru('routes.notFound.title'))} · `)); });
});

test('SH-25 the no access screen and its tab title are in Russian', async () => {
  start({ lang: 'ru', resolve: { status: 403 }, tree: { status: 403 }, role: null });
  expect(await screen.findByRole('heading', { level: 1, name: ru('routes.noAccess.title') })).toBeTruthy();
  await waitFor(() => { expect(document.title).toMatch(new RegExp(`^${escaped(ru('routes.noAccess.title'))} · `)); });
  expect(screen.queryByText('No access')).toBeNull();
});
