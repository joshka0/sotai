// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import i18next from 'i18next';
import { ago } from '../../spaceHome/page/world.steps';
import { answer, startSettings } from './settings.world.steps';
import german from '../../i18n/de.json';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

afterEach(async () => { await i18next.changeLanguage('en'); });

// SS-95: "Each text follows a language change." The save bar prints "Discard", "No unsaved changes", "Saving…", "Not saved" and
// "N unsaved changes" as English literals, as the React SaveBar did, so a page in another language (German here) keeps English words in its bar.
test('SS-95 the save bar of a German page has no English words', async () => {
  startSettings({ handlers: { 'GET /api/auth/state': () => answer({
    user: { id: 'owner', name: 'Casey', email: 'casey@example.com', isAdmin: false, lang: 'de', createdAt: ago(100) }, memberships: { eng: 'admin' }, signIn: { microsoft: false, bootstrap: false },
  }) } });
  expect((await screen.findByRole('heading', { level: 1, name: german.spaceSettings.title })).textContent).toBe(german.spaceSettings.title);
  expect(await screen.findByRole('button', { name: german.spaceSettings.save })).toBeTruthy();
  expect(screen.queryByText('Discard')).toBeNull();
  expect(screen.queryByText(/No unsaved changes/)).toBeNull();
});
