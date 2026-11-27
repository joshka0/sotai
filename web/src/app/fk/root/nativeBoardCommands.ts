import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { storeBoardMode } from '../../../diagrams/boardMode';
import { CanvasAction, Message as BoardMessage } from '../../../diagrams/native/model';
import { request } from '../../api-request';
import { assignedPage } from '../../offline/events';
import { getLocalPage } from '../../offline/localPages';
import { fetchPage } from '../../routes/fetchPage';
import { BridgeEvent } from './bridge';
import { Message } from './message';
import { RootBridge } from './services';

const PageRole = Schema.Struct({ role: Schema.NullOr(Schema.Literals(['admin', 'editor', 'viewer'])) });

async function pagePermission(pageId: string, signal: AbortSignal): Promise<'edit' | 'view' | 'unavailable'> {
  try {
    const raw = await request<unknown>(`/api/pages/${encodeURIComponent(pageId)}/my-role`, { signal });
    const { role } = Schema.decodeUnknownSync(PageRole)(raw);

    return role === 'admin' || role === 'editor' ? 'edit' : 'view';
  } catch {
    signal.throwIfAborted();

    return 'unavailable';
  }
}

export const LoadPage = Command.define('LoadNativeBoardPage', {
  args: {
    generation: Schema.Number,
    lifetime: Schema.Number,
    branch: Schema.Number,
    pathname: Schema.String,
    pageId: Schema.String,
    space: Schema.String,
    attempt: Schema.Number,
  },
  messages: [Message.Bridge, Message.EffectFinished],
  execute: (args) =>
    Effect.flatMap(RootBridge, (bridge) => {
      const signal = bridge.signal(args.lifetime, args.branch, args.generation, args.pathname);

      const finish = (message: BoardMessage) =>
        Message.Bridge({
          event: BridgeEvent.NativeBoard({
            generation: args.generation,
            lifetime: args.lifetime,
            attempt: args.attempt,
            message,
          }),
        });

      const request = Effect.tryPromise({
        try: async () => {
          const initialId = assignedPage(args.pageId)?.id ?? args.pageId;
          let page;

          try {
            page = await fetchPage(initialId, signal);
          } catch (error) {
            const assigned = assignedPage(args.pageId);

            if (signal.aborted || !assigned || assigned.id === initialId) throw error;
            page = await fetchPage(assigned.id, signal);
          }

          if (page.kind !== 'board' || page.space !== args.space) return null;
          const assigned = assignedPage(args.pageId);

          if (assigned && assigned.space !== args.space) return null;
          const id = assigned?.id ?? args.pageId;
          const source = getLocalPage(args.pageId) && !assigned ? 'local' : 'server';
          const permission = source === 'local' ? 'view' : await pagePermission(id, signal);

          return { id, title: page.title, path: page.path, icon: page.icon ?? null, source, permission } as const;
        },
        catch: (error) => error,
      }).pipe(
        Effect.match({
          onFailure: () => (signal.aborted ? Message.EffectFinished() : finish(BoardMessage.Failed())),
          onSuccess: (page) => (signal.aborted ? Message.EffectFinished() : page ? finish(BoardMessage.PageLoaded({ page })) : finish(BoardMessage.Failed())),
        }),
      );

      const stopped = Effect.callback<ReturnType<typeof Message.Bridge> | ReturnType<typeof Message.EffectFinished>>((resume) => {
        if (signal.aborted) {
          resume(Effect.succeed(Message.EffectFinished()));

          return;
        }

        const abort = () => resume(Effect.succeed(Message.EffectFinished()));
        signal.addEventListener('abort', abort, { once: true });

        return Effect.sync(() => signal.removeEventListener('abort', abort));
      });

      return Effect.raceFirst(request, stopped);
    }),
});

export const RunCanvas = Command.define('RunNativeBoardAction', {
  args: {
    generation: Schema.Number,
    lifetime: Schema.Number,
    attempt: Schema.Number,
    action: CanvasAction,
    editId: Schema.optional(Schema.Number),
    accepted: Schema.optional(Schema.Number),
    selectionSource: Schema.optional(Schema.String),
  },
  messages: [Message.Bridge, Message.EffectFinished],
  execute: (args) =>
    Effect.map(RootBridge, (bridge) => {
      if (args.action._tag === 'FocusElement' && window.location.search !== args.action.search) return Message.EffectFinished();
      const result = bridge.board.perform(args, args.action, args.accepted);
      const historyRevision = result?.type === 'history' ? bridge.board.historyRevision() : undefined;

      if (args.action._tag === 'CommitText') {
        return Message.Bridge({
          event: BridgeEvent.NativeBoard({
            generation: args.generation,
            lifetime: args.lifetime,
            attempt: args.attempt,
            message: BoardMessage.TextFinished({
              token: args.action.token,
              ok: result?.type === 'history' && !result.skipped,
              canUndo: result?.type === 'history' && result.canUndo,
              canRedo: result?.type === 'history' && result.canRedo,
              ...(historyRevision === undefined ? {} : { historyRevision }),
            }),
          }),
        });
      }

      if (args.editId !== undefined) {
        return Message.Bridge({
          event: BridgeEvent.NativeBoard({
            generation: args.generation,
            lifetime: args.lifetime,
            attempt: args.attempt,
            message: BoardMessage.EditFinished({
              id: args.editId,
              ok: result?.type === 'history',
              canUndo: result?.type === 'history' && result.canUndo,
              canRedo: result?.type === 'history' && result.canRedo,
              skipped: result?.type === 'history' ? result.skipped : 0,
              reason: result?.type === 'failed' ? result.reason : 'failed',
              ...(args.accepted === undefined ? {} : { accepted: args.accepted }),
              ...(result?.type === 'history' && result.selected && args.selectionSource
                ? { selected: result.selected, selectionSource: args.selectionSource }
                : {}),
              ...(historyRevision === undefined ? {} : { historyRevision }),
            }),
          }),
        });
      }

      if (args.action._tag === 'OpenImagePicker' && (!result || result.type !== 'projected')) {
        return Message.Bridge({
          event: BridgeEvent.NativeBoard({
            generation: args.generation,
            lifetime: args.lifetime,
            attempt: args.attempt,
            message: BoardMessage.ActionFailed({ reason: 'imageFailed' }),
          }),
        });
      }

      if (args.action._tag === 'InsertImages') {
        if (result?.type === 'waiting') return Message.EffectFinished();

        return Message.Bridge({
          event: BridgeEvent.NativeBoard({
            generation: args.generation,
            lifetime: args.lifetime,
            attempt: args.attempt,
            message: BoardMessage.ImageFinished({
              token: args.action.token,
              ok: result?.type === 'history',
              canUndo: result?.type === 'history' && result.canUndo,
              canRedo: result?.type === 'history' && result.canRedo,
              ...(historyRevision === undefined ? {} : { historyRevision }),
            }),
          }),
        });
      }

      if (args.action._tag === 'Export' && (!result || result.type !== 'projected')) {
        return Message.Bridge({
          event: BridgeEvent.NativeBoard({
            generation: args.generation,
            lifetime: args.lifetime,
            attempt: args.attempt,
            message: BoardMessage.ExportFinished({ attempt: args.action.attempt, ok: false }),
          }),
        });
      }

      if (!result || result.type === 'projected' || result.type === 'waiting') return Message.EffectFinished();

      const message =
        result.type === 'history'
          ? BoardMessage.HistoryChanged({
              canUndo: result.canUndo,
              canRedo: result.canRedo,
              skipped: result.skipped,
              historyRevision: bridge.board.historyRevision(),
            })
          : BoardMessage.ActionFailed({ reason: result.reason });

      return Message.Bridge({ event: BridgeEvent.NativeBoard({ generation: args.generation, lifetime: args.lifetime, attempt: args.attempt, message }) });
    }),
});

export const CheckPermission = Command.define('CheckNativeBoardPermission', {
  args: {
    generation: Schema.Number,
    lifetime: Schema.Number,
    branch: Schema.Number,
    pathname: Schema.String,
    attempt: Schema.Number,
    pageId: Schema.String,
    permissionAttempt: Schema.Number,
  },
  messages: [Message.Bridge, Message.EffectFinished],
  execute: (args) =>
    Effect.flatMap(RootBridge, (bridge) => {
      const signal = bridge.signal(args.lifetime, args.branch, args.generation, args.pathname);

      return Effect.tryPromise({ try: () => pagePermission(args.pageId, signal), catch: (error) => error }).pipe(
        Effect.match({
          onFailure: () => Message.EffectFinished(),
          onSuccess: (permission) =>
            signal.aborted
              ? Message.EffectFinished()
              : Message.Bridge({
                  event: BridgeEvent.NativeBoard({
                    generation: args.generation,
                    lifetime: args.lifetime,
                    attempt: args.attempt,
                    message: BoardMessage.PermissionChanged({ id: args.pageId, attempt: args.permissionAttempt, permission }),
                  }),
                }),
        }),
      );
    }),
});

export const StoreMode = Command.define('StoreNativeBoardMode', {
  args: {
    generation: Schema.Number,
    lifetime: Schema.Number,
    branch: Schema.Number,
    pathname: Schema.String,
    mode: Schema.Literals(['view', 'edit']),
    compact: Schema.Boolean,
  },
  messages: [Message.EffectFinished],
  execute: (args) =>
    Effect.map(RootBridge, (bridge) => {
      if (!bridge.signal(args.lifetime, args.branch, args.generation, args.pathname).aborted) storeBoardMode(args.mode, args.compact);

      return Message.EffectFinished();
    }),
});
