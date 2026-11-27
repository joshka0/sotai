// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import type { UiLanguage, User } from '@shared/contracts';
import { LANG_STORAGE_KEY, setUiLanguage } from '../../../i18n';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { captureSession, signalUnauthorized } from '../session/unauthorized';
import { deferredResponse, jsonResponse } from '../network.steps';
import { backgroundApiFixtures, signedInFixture } from './acceptance.steps';
import { startApplication } from './program';

const source = UI_LANGUAGES.find((language) => language === 'en');

const target = UI_LANGUAGES.find((language) => language !== source);

if (!source || !target) throw new Error('Language race acceptance needs two shipped UI bundles');

const languages = { source, target };

// Transport fixture only. The root owns refresh, observation and reconciliation.
async function languageStory(run: (story: Awaited<ReturnType<typeof openStory>>) => Promise<void>) {
  const story = await openStory();

  try {
    await run(story);
  } finally {
    await story.close();
  }
}

async function openStory() {
  await i18next.changeLanguage(languages.source);
  localStorage.clear();
  window.history.replaceState(null, '', '/trash');
  const reads: ReturnType<typeof deferredResponse>[] = [];
  const writes: ReturnType<typeof deferredResponse>[] = [];
  let authReads = 0;
  let profile: User = { ...signedInFixture.user, lang: languages.source };
  vi.stubGlobal('WebSocket', undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const path = new URL(String(input), location.origin).pathname;

      if (path === '/api/auth/state') {
        authReads++;

        if (authReads === 1) return Promise.resolve(jsonResponse({ ...signedInFixture, user: profile }));
        const held = deferredResponse();
        reads.push(held);

        return held.response;
      }

      if (path === '/api/me/preferences') {
        const held = deferredResponse();
        writes.push(held);

        return held.response;
      }

      if (path === '/api/trash') return Promise.resolve(jsonResponse({ items: [], total: 0, spaces: [] }));

      if (path === '/api/trash/settings') return Promise.resolve(jsonResponse({ retentionDays: 30 }));

      return Promise.resolve(jsonResponse(backgroundApiFixtures[path] ?? {}));
    }),
  );
  const wrapper = document.createElement('div');
  const root = document.createElement('div');
  root.id = 'language-race-root';
  wrapper.append(root);
  document.body.append(wrapper);
  const app = startApplication(root);
  await screen.findByRole('heading', { name: i18next.getFixedT(languages.source, 'app')('trash.title') });

  async function refresh(withdraw = false) {
    const count = reads.length;

    if (withdraw) signalUnauthorized(captureSession());
    else window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(reads).toHaveLength(count + 1));

    return reads[count];
  }

  async function choose(language: UiLanguage) {
    const count = writes.length;
    const done = setUiLanguage(language);
    await waitFor(() => expect(writes).toHaveLength(count + 1));

    return { done, write: writes[count] };
  }

  async function applyRead(held: ReturnType<typeof deferredResponse>, lang: UiLanguage = languages.source, id = profile.id) {
    // This role transition is a read-completion witness in the native child.
    const changedIdentity = id !== profile.id;
    const count = reads.length;
    profile = { ...profile, lang, id, isAdmin: !profile.isAdmin };
    held.release(jsonResponse({ ...signedInFixture, user: profile }));

    if (changedIdentity) {
      await waitFor(() => expect(reads).toHaveLength(count + 1));
      reads[count].release(jsonResponse({ ...signedInFixture, user: profile }));
    }

    await waitFor(() => expect(screen.queryByRole('spinbutton') !== null).toBe(profile.isAdmin));
  }

  async function assertLanguage(language: UiLanguage) {
    await waitFor(() => {
      expect(document.documentElement.lang).toBe(language);
      expect(screen.getByRole('heading', { name: i18next.getFixedT(language, 'app')('trash.title') })).toBeTruthy();
    });
    expect(i18next.language).toBe(language);
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe(language);
  }

  return {
    refresh,
    choose,
    applyRead,
    assertLanguage,
    async close() {
      for (const held of reads) held.release(jsonResponse({ ...signedInFixture, user: profile }));

      for (const held of writes) held.release(jsonResponse(profile));
      await app.dispose();
      wrapper.remove();
      vi.unstubAllGlobals();
      localStorage.clear();
      window.history.replaceState(null, '', '/');
    },
  };
}

test('S3A1-63 a profile read started before a choice cannot undo its pending write', () =>
  languageStory(async (story) => {
    const read = await story.refresh();
    const choice = await story.choose(languages.target);
    await story.applyRead(read);
    await story.assertLanguage(languages.target);
    choice.write.release(jsonResponse(signedInFixture.user));
    await choice.done;
  }));

test('S3A1-63 a read started during a pending choice cannot restore the old profile language', () =>
  languageStory(async (story) => {
    const choice = await story.choose(languages.target);
    const read = await story.refresh();
    await story.applyRead(read);
    await story.assertLanguage(languages.target);
    choice.write.release(jsonResponse(signedInFixture.user));
    await choice.done;
  }));

test('S3A1-63 a stale read finishing after the preference write cannot overwrite the choice', () =>
  languageStory(async (story) => {
    const choice = await story.choose(languages.target);
    const read = await story.refresh();
    choice.write.release(jsonResponse(signedInFixture.user));
    await choice.done;
    await story.applyRead(read);
    await story.assertLanguage(languages.target);
  }));

test('S3A1-63 a failed preference write keeps the choice through a later profile read', () =>
  languageStory(async (story) => {
    const choice = await story.choose(languages.target);
    choice.write.release(jsonResponse({ error: 'Preference write failed' }, 500));
    await choice.done;
    await story.applyRead(await story.refresh());
    await story.assertLanguage(languages.target);
  }));

test('S3A1-63 completion of an older choice cannot release the newer pending choice', () =>
  languageStory(async (story) => {
    const older = await story.choose(languages.target);
    const newer = await story.choose(languages.source);
    older.write.release(jsonResponse(signedInFixture.user));
    await older.done;
    await story.applyRead(await story.refresh(), languages.target);
    await story.assertLanguage(languages.source);
    newer.write.release(jsonResponse(signedInFixture.user));
    await newer.done;
  }));

test.each(['identity change', 'new generation'] as const)('S3A1-63 a fresh session applies its own profile after a failed choice (%s)', (mode) =>
  languageStory(async (story) => {
    const choice = await story.choose(languages.target);
    choice.write.release(jsonResponse({ error: 'Preference write failed' }, 500));
    await choice.done;
    const previous = captureSession();
    expect(previous).not.toBeNull();
    const read = await story.refresh(mode === 'new generation');
    await story.applyRead(read, languages.source, mode === 'identity change' ? 'next-owner' : 'owner');
    await story.assertLanguage(languages.source);
    expect(captureSession()?.generation).toBeGreaterThan(previous?.generation ?? 0);
  }),
);

test('S3A1-63 a fresh profile read after a successful write still applies a later profile preference', () =>
  languageStory(async (story) => {
    const choice = await story.choose(languages.target);
    choice.write.release(jsonResponse(signedInFixture.user));
    await choice.done;
    await story.applyRead(await story.refresh(), languages.source);
    await story.assertLanguage(languages.source);
  }));
