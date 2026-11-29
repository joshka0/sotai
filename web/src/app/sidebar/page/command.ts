import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import i18next from 'i18next';
import { api } from '../../api';
import { TrashEffects } from '../../fk/uiEffects';
import { clearTreeReveal } from '../treeRevealStore';
import { Message } from './message';
import { Stored } from './model';
import type { StarsValue } from './schemas';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

const SPRING_OPEN_MS = 600;

export const CHANGES_CLOSE_MS = 180;

const KEYS = (space: string) => ({
  expanded: `sotai:expanded:${space}`,
  tagsOpen: `sotai:tags-open:${space}`,
  tagsExpanded: `sotai:tags-expanded:${space}`,
  agentOpen: `sotai:agent-section-open:${space}`,
  agentExpanded: `sotai:agent-expanded:${space}`,
});

const read = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);

    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
};

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

/** Reads what the browser kept for this space. A missing or damaged value is the empty one. */
export const LoadStored = Command.define('SidebarLoadStored', {
  args: { space: Schema.String },
  messages: [Message.LoadedStored],
  execute: ({ space }) =>
    Effect.sync(() => {
      const keys = KEYS(space);

      const stored: Stored = {
        space,
        expanded: strings(read(keys.expanded)),
        tagsOpen: read(keys.tagsOpen) === true,
        tagsExpanded: strings(read(keys.tagsExpanded)),
        agentOpen: read(keys.agentOpen) === true,
        agentExpanded: strings(read(keys.agentExpanded)),
      };

      return Message.LoadedStored({ stored });
    }),
});

export const StoredKey = Schema.Literals(['expanded', 'tagsOpen', 'tagsExpanded', 'agentOpen', 'agentExpanded']);

/** Writes one stored value. A full or blocked storage keeps the state in memory only. */
export const SaveStored = Command.define('SidebarSaveStored', {
  args: { space: Schema.String, key: StoredKey, json: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ space, key, json }) =>
    Effect.sync(() => {
      try {
        localStorage.setItem(KEYS(space)[key], json);
      } catch {
        /* storage unavailable: the state stays in memory */
      }

      return Message.EffectFinished();
    }),
});

export const ClearReveal = Command.define('SidebarClearReveal', {
  messages: [Message.EffectFinished],
  execute: Effect.sync(() => {
    clearTreeReveal();

    return Message.EffectFinished();
  }),
});

export const nextFrame = Effect.callback<void>((resume) => {
  const frame = requestAnimationFrame(() => resume(Effect.void));

  return Effect.sync(() => cancelAnimationFrame(frame));
});

/** Scrolls a tree row to the middle of the list, after the render that opened its ancestors. */
export const ScrollToRow = Command.define('SidebarScrollToRow', {
  args: { id: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ id }) =>
    nextFrame.pipe(
      Effect.map(() => {
        document.querySelector<HTMLElement>(`[data-tree-page-id="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });

        return Message.EffectFinished();
      }),
    ),
});

export const FocusElement = Command.define('SidebarFocusElement', {
  args: { id: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ id }) =>
    nextFrame.pipe(
      Effect.map(() => {
        document.getElementById(id)?.focus({ preventScroll: true });

        return Message.EffectFinished();
      }),
    ),
});

/** Opens the native file picker of an input that is always in the page. */
export const OpenPicker = Command.define('SidebarOpenPicker', {
  args: { id: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ id }) =>
    Effect.sync(() => {
      document.getElementById(id)?.click();

      return Message.EffectFinished();
    }),
});

/** Empties a file input, so the same file can be picked twice in a row. */
export const ResetPicker = Command.define('SidebarResetPicker', {
  args: { id: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ id }) =>
    Effect.sync(() => {
      const input = document.getElementById(id);

      if (input instanceof HTMLInputElement) input.value = '';

      return Message.EffectFinished();
    }),
});

export const WaitSpringOpen = Command.define('SidebarWaitSpringOpen', {
  args: { id: Schema.String, sequence: Schema.Number },
  messages: [Message.SpringOpenDue],
  execute: ({ id, sequence }) => Effect.sleep(`${SPRING_OPEN_MS} millis`).pipe(Effect.as(Message.SpringOpenDue({ id, sequence }))),
});

export const WaitChangesClose = Command.define('SidebarWaitChangesClose', {
  args: { sequence: Schema.Number },
  messages: [Message.ChangesCloseDue],
  execute: ({ sequence }) => Effect.sleep(`${CHANGES_CLOSE_MS} millis`).pipe(Effect.as(Message.ChangesCloseDue({ sequence }))),
});

export const toast = (text: string, tone: 'error' | 'info') =>
  Effect.flatMap(TrashEffects, (service) => service.toast({ text, tone, href: null, label: null }));

/** The absolute page link on the clipboard. Where the clipboard refuses, the toast shows the link itself. */
export const CopyLink = Command.define('SidebarCopyLink', {
  args: { space: Schema.String, id: Schema.String, locale: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ space, id, locale }) =>
    Effect.gen(function* () {
      const url = `${window.location.origin}/s/${encodeURIComponent(space)}/p/${encodeURIComponent(id)}`;

      const copied = yield* attempt(() => navigator.clipboard.writeText(url)).pipe(
        Effect.as(true),
        Effect.catch(() => Effect.succeed(false)),
      );

      yield* toast(copied ? String(i18next.getFixedT(locale, 'app')('sidebar.tree.linkCopied')) : url, 'info');

      return Message.EffectFinished();
    }),
});

const toggled = (stars: StarsValue, kind: 'space' | 'page', id: string, starred: boolean): StarsValue => {
  const key = kind === 'space' ? 'spaces' : 'pages';
  const list = stars[key];

  if (list.includes(id) === starred) return stars;

  return { ...stars, [key]: starred ? [...list, id] : list.filter((item) => item !== id) };
};

/** Toggles a star in the shared cache at once, puts the old value back on failure and refreshes from the server after. */
export const ToggleStar = Command.define('SidebarToggleStar', {
  args: { kind: Schema.Literals(['space', 'page']), id: Schema.String, starred: Schema.Boolean },
  messages: [Message.EffectFinished],
  execute: ({ kind, id, starred }) =>
    Effect.gen(function* () {
      const client = (yield* QueryStore).client();
      yield* Effect.promise(() => client.cancelQueries({ queryKey: ['stars'] }));
      const previous = client.getQueryData<StarsValue>(['stars']);
      client.setQueryData<StarsValue>(['stars'], (current) => toggled(current ?? { spaces: [], pages: [] }, kind, id, starred));
      yield* attempt(() => (kind === 'space' ? api.setSpaceStar(id, starred) : api.setPageStar(id, starred))).pipe(
        Effect.catch(() =>
          Effect.sync(() => {
            if (previous) client.setQueryData(['stars'], previous);
          }),
        ),
      );
      yield* Effect.promise(() => client.invalidateQueries({ queryKey: ['stars'] }));

      return Message.EffectFinished();
    }),
});

/** Reads the tree again through the shared cache: the Retry of a tree that failed to load. */
export const RefetchTree = Command.define('SidebarRefetchTree', {
  args: { space: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ space }) =>
    Effect.flatMap(QueryStore, (store) => Effect.promise(() => store.client().refetchQueries({ queryKey: ['tree', space] }))).pipe(
      Effect.as(Message.EffectFinished()),
    ),
});

