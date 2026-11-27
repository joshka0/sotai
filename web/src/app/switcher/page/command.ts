import { Context, Effect, Layer, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { apiErrorText } from '../../errorText';
import { track } from '../../../analytics';
import { NavigationEffect, TrashEffects } from '../../fk/uiEffects';
import { OfflineUnsupportedError } from '../../offline/createPage';
import { Message } from './message';
import { RecentPage, SavedSearch, SearchHit, SpaceSummary, ThemeMode } from './model';
import i18next from 'i18next';
import { attempt } from '../../fk/attempt';

export const SEARCH_DELAY = '200 millis';

const RECENTS_KEY = 'sotai:recents';

const THEME_KEY = 'sotai:theme';

/** What the switcher needs from the session's React-free side. `createPage` keeps the offline path and the query cache. */
export class SwitcherEffects extends Context.Service<
  SwitcherEffects,
  {
    createPage: (input: { space: string; kind: string; locale: string }) => Effect.Effect<{ url: string; local: boolean }, unknown>;
  }
>()('sotai/switcher/SwitcherEffects') {}

export const readTheme = (): ThemeMode => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(THEME_KEY) ?? '"system"');

    return Schema.is(ThemeMode)(value) ? value : 'system';
  } catch {
    return 'system';
  }
};

const readRecents = (): ReadonlyArray<RecentPage> => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]');

    return Array.isArray(value) ? value.filter(Schema.is(RecentPage)) : [];
  } catch {
    return [];
  }
};

const text = (locale: string, error: unknown, key: string): string => apiErrorText(i18next.getFixedT(locale, 'app') as never, error, key);

const decode =
  <A>(schema: Schema.Schema<A>) =>
  (value: unknown): ReadonlyArray<A> =>
    Array.isArray(value) ? value.filter(Schema.is(schema)) : [];

export const LoadSpaces = Command.define('SwitcherLoadSpaces', {
  messages: [Message.LoadedSpaces],
  execute: attempt(() => api.listSpaces()).pipe(
    Effect.map((data) => Message.LoadedSpaces({ spaces: decode(SpaceSummary)(data.spaces) })),
    Effect.catch(() => Effect.succeed(Message.LoadedSpaces({ spaces: [] }))),
  ),
});

export const LoadSaved = Command.define('SwitcherLoadSaved', {
  messages: [Message.LoadedSaved],
  execute: attempt(() => api.listSavedSearches()).pipe(
    Effect.map((data) => Message.LoadedSaved({ saved: decode(SavedSearch)(data.searches) })),
    Effect.catch(() => Effect.succeed(Message.LoadedSaved({ saved: [] }))),
  ),
});

/** Reads recents, then keeps only pages the server still shows. A failed check shows none and removes none. */
export const LoadRecents = Command.define('SwitcherLoadRecents', {
  messages: [Message.LoadedRecents],
  execute: Effect.gen(function* () {
    const recents = readRecents();

    if (recents.length === 0) return Message.LoadedRecents({ recents: [] });
    const { valid } = yield* attempt(() => api.validateRecentPages({ pages: recents.map((page) => ({ space: page.space, id: page.id })) }));
    const keys = new Set(valid);
    const live = recents.filter((page) => keys.has(`${page.space}:${page.id}`));

    if (live.length !== recents.length) yield* Effect.sync(() => localStorage.setItem(RECENTS_KEY, JSON.stringify(live)));

    return Message.LoadedRecents({ recents: live });
  }).pipe(Effect.catch(() => Effect.succeed(Message.LoadedRecents({ recents: [] })))),
});

/** The debounce: the answer runs a search only if nothing changed the query or scope meanwhile. */
export const WaitForSearch = Command.define('SwitcherWaitForSearch', {
  args: { version: Schema.Number },
  messages: [Message.SearchDue],
  execute: ({ version }) => Effect.sleep(SEARCH_DELAY).pipe(Effect.as(Message.SearchDue({ version }))),
});

export const RunSearch = Command.define('SwitcherRunSearch', {
  args: { version: Schema.Number, query: Schema.String, space: Schema.String },
  messages: [Message.LoadedSearch],
  execute: ({ version, query, space }) =>
    attempt(() => api.search(query, space)).pipe(
      Effect.map((data) => Message.LoadedSearch({ version, query, hits: decode(SearchHit)(data.hits) })),
      Effect.catch(() => Effect.succeed(Message.LoadedSearch({ version, query, hits: [] }))),
    ),
});

export const CreateSaved = Command.define('SwitcherCreateSaved', {
  args: { name: Schema.String, query: Schema.String, space: Schema.NullOr(Schema.String), locale: Schema.String },
  messages: [Message.SavedSearchDone, Message.FailedSave],
  execute: ({ name, query, space, locale }) =>
    Effect.gen(function* () {
      const effects = yield* TrashEffects;

      return yield* attempt(() => api.createSavedSearch({ name, query, space })).pipe(
        Effect.andThen(() => effects.toast({ text: i18next.getFixedT(locale, 'app')('search.saved.saved'), tone: 'info', href: null, label: null })),
        Effect.as(Message.SavedSearchDone()),
        Effect.catch((error) =>
          effects.toast({ text: text(locale, error, 'search.saved.saveFailed'), tone: 'error', href: null, label: null }).pipe(Effect.as(Message.FailedSave())),
        ),
      );
    }),
});

export const DeleteSaved = Command.define('SwitcherDeleteSaved', {
  args: { id: Schema.String, locale: Schema.String },
  messages: [Message.DeletedSaved, Message.FailedDelete],
  execute: ({ id, locale }) =>
    Effect.gen(function* () {
      const effects = yield* TrashEffects;

      return yield* attempt(() => api.deleteSavedSearch(id)).pipe(
        Effect.as(Message.DeletedSaved({ id })),
        Effect.catch((error) =>
          effects
            .toast({ text: text(locale, error, 'search.saved.deleteFailed'), tone: 'error', href: null, label: null })
            .pipe(Effect.as(Message.FailedDelete())),
        ),
      );
    }),
});

export const CreatePage = Command.define('SwitcherCreatePage', {
  args: { space: Schema.String, kind: Schema.String, locale: Schema.String },
  messages: [Message.CreatedPage, Message.FailedCreate],
  execute: ({ space, kind, locale }) =>
    Effect.gen(function* () {
      const effects = yield* SwitcherEffects;
      const notices = yield* TrashEffects;

      return yield* effects.createPage({ space, kind, locale }).pipe(
        Effect.tap(({ local }) =>
          local ? notices.toast({ text: i18next.getFixedT(locale, 'app')('offline.createdLocally'), tone: 'info', href: null, label: null }) : Effect.void,
        ),
        Effect.map(({ url }) => Message.CreatedPage({ url })),
        Effect.catch((error) =>
          notices
            .toast({
              text:
                error instanceof OfflineUnsupportedError
                  ? i18next.getFixedT(locale, 'app')('offline.unsupportedKind')
                  : text(locale, error, 'sidebar.createPageFailed'),
              tone: 'error',
              href: null,
              label: null,
            })
            .pipe(Effect.as(Message.FailedCreate())),
        ),
      );
    }),
});

export const Navigate = Command.define('SwitcherNavigate', {
  args: { url: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ url }) =>
    Effect.gen(function* () {
      const navigation = yield* NavigationEffect;
      yield* navigation.navigate(url);

      return Message.EffectFinished();
    }),
});


export const TrackSearch = Command.define('SwitcherTrackSearch', {
  args: { hasResults: Schema.Boolean },
  messages: [Message.EffectFinished],
  execute: ({ hasResults }) =>
    Effect.sync(() => {
      track('search', { has_results: hasResults });

      return Message.EffectFinished();
    }),
});

export const SetCaret = Command.define('SwitcherSetCaret', {
  args: { id: Schema.String, caret: Schema.NullOr(Schema.Number) },
  messages: [Message.EffectFinished],
  // After the render that shows the new value: setting a value moves the caret to its end.
  execute: ({ id, caret }) =>
    Effect.callback<typeof Message.EffectFinished.Type>((resume) => {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const input = document.getElementById(id);

          if (input instanceof HTMLInputElement) {
            input.focus();
            const at = caret ?? input.value.length;
            input.setSelectionRange(at, at);
          }

          resume(Effect.succeed(Message.EffectFinished()));
        }),
      );
    }),
});

export const switcherLayer = (value: typeof SwitcherEffects.Service) => Layer.succeed(SwitcherEffects, SwitcherEffects.of(value));
