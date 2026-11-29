import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import type { TableColumn } from '@shared/contracts';
import { api } from '../../api';
import { makeRowId } from '../../../tables/patch';
import type { TablePatch } from '../../../tables/types';
import type { RowValues } from '../grid/cells';
import { Message } from './message';
import { sessionFor } from './session';
import { attempt } from '../../fk/attempt';

const Opaque = <T>() => Schema.declare((_: unknown): _ is T => true);

/** The `user` column's candidates. A failed or slow request leaves the list empty and the table works. */
const MENTIONABLE_FRESH_MS = 5 * 60_000;

const mentionableCache = new Map<string, Readonly<{ at: number; names: ReadonlyArray<string> }>>();

export const LoadMentionable = Command.define('LoadNativeTableMentionable', {
  args: { space: Schema.String },
  messages: [Message.LoadedMentionable],
  execute: ({ space }) =>
    Effect.tryPromise(async () => {
      const cached = mentionableCache.get(space);

      if (cached && Date.now() - cached.at < MENTIONABLE_FRESH_MS) return cached.names;
      const names = (await api.listMentionable(space)).users.map((user) => user.username);
      mentionableCache.set(space, { at: Date.now(), names });

      return names;
    }).pipe(
      Effect.map((names) => Message.LoadedMentionable({ mentionable: names })),
      Effect.catch(() => Effect.succeed(Message.LoadedMentionable({ mentionable: [] }))),
    ),
});

export const ApplyPatches = Command.define('ApplyNativeTablePatches', {
  args: { key: Schema.String, patches: Opaque<ReadonlyArray<TablePatch>>() },
  messages: [Message.Completed],
  execute: ({ key, patches }) =>
    Effect.sync(() => {
      sessionFor(key)?.apply(patches);

      return Message.Completed();
    }),
});

/** Row ids are random, so they come from a command and `update` stays pure. */
export const CreateRows = Command.define('CreateNativeTableRows', {
  args: { key: Schema.String, at: Schema.Number, rows: Opaque<ReadonlyArray<RowValues>>() },
  messages: [Message.Completed],
  execute: ({ key, at, rows }) =>
    Effect.sync(() => {
      sessionFor(key)?.apply([{ kind: 'rows:create', at, rows: rows.map((values) => ({ id: makeRowId(), values: { ...values } })) }]);

      return Message.Completed();
    }),
});

export const CreateOptions = Command.define('CreateNativeTableOptions', {
  args: { key: Schema.String, column: Opaque<TableColumn>(), values: Schema.Array(Schema.String) },
  messages: [Message.Completed],
  execute: ({ key, column, values }) =>
    Effect.sync(() => {
      const options = [...(column.options ?? []), ...values.map((value) => ({ value, color: 'gray' as const }))];
      sessionFor(key)?.apply([{ kind: 'columns:update', id: column.id, patch: { options } }]);

      return Message.Completed();
    }),
});

export const Undo = Command.define('UndoNativeTable', {
  args: { key: Schema.String },
  messages: [Message.Completed],
  execute: ({ key }) =>
    Effect.sync(() => {
      sessionFor(key)?.undo();

      return Message.Completed();
    }),
});

export const Redo = Command.define('RedoNativeTable', {
  args: { key: Schema.String },
  messages: [Message.Completed],
  execute: ({ key }) =>
    Effect.sync(() => {
      sessionFor(key)?.redo();

      return Message.Completed();
    }),
});

export const WriteClipboard = Command.define('WriteNativeTableClipboard', {
  args: { text: Schema.String },
  messages: [Message.Completed, Message.CopyFailed],
  execute: ({ text }) =>
    attempt(() => navigator.clipboard.writeText(text)).pipe(
      Effect.as(Message.Completed()),
      Effect.catch(() => Effect.succeed(Message.CopyFailed())),
    ),
});

const nextFrame = Effect.callback<void>((resume) => {
  const id = requestAnimationFrame(() => {
    requestAnimationFrame(() => resume(Effect.void));
  });

  return Effect.sync(() => cancelAnimationFrame(id));
});

export const ScrollTo = Command.define('ScrollNativeTable', {
  args: { id: Schema.String, top: Schema.Number, left: Schema.Number },
  messages: [Message.Completed],
  execute: ({ id, top, left }) =>
    Effect.sync(() => {
      document.getElementById(id)?.scrollTo({ top, left });

      return Message.Completed();
    }),
});

export const FocusGrid = Command.define('FocusNativeTableGrid', {
  args: { id: Schema.String },
  messages: [Message.Completed],
  execute: ({ id }) =>
    nextFrame.pipe(
      Effect.map(() => {
        document.getElementById(id)?.focus({ preventScroll: true });

        return Message.Completed();
      }),
    ),
});

export const FocusEditor = Command.define('FocusNativeTableEditor', {
  args: { id: Schema.String, select: Schema.Boolean },
  messages: [Message.Completed],
  execute: ({ id, select }) =>
    nextFrame.pipe(
      Effect.map(() => {
        const input = document.getElementById(id);

        if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) {
          input.focus({ preventScroll: true });

          if (select) input.select();
          else if (input instanceof HTMLTextAreaElement || input.type === 'text') input.setSelectionRange(input.value.length, input.value.length);
        }

        return Message.Completed();
      }),
    ),
});

/** Returns focus to a control, such as the button that opened a panel. */
export const FocusControl = Command.define('FocusNativeTableControl', {
  args: { id: Schema.String },
  messages: [Message.Completed],
  execute: ({ id }) =>
    nextFrame.pipe(
      Effect.map(() => {
        document.getElementById(id)?.focus({ preventScroll: true });

        return Message.Completed();
      }),
    ),
});
