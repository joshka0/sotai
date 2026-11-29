import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { describePath, sendFeedback } from '../../../sentry';
import { toast } from './command';
import { translator } from './createCommands';
import { Message } from './message';
import { clearScreenshot, heldScreenshot } from './reportAttachment';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

/** The kind of the open page, from the page the shared query cache already holds. A report names it without a request. */
const pageKind = (pathname: string): Effect.Effect<string | undefined, never, QueryStore> =>
  Effect.flatMap(QueryStore, (store) =>
    Effect.try(() => {
      const pageId = /^\/s\/[^/]+\/p\/([^/]+)/.exec(pathname)?.[1];
      const cached = pageId ? store.client().getQueryData<{ kind?: string }>(['page', decodeURIComponent(pageId)]) : undefined;

      return cached?.kind;
    }).pipe(Effect.catch(() => Effect.succeed(undefined))),
  );

/** Sends the report to Sentry with the screenshot in hand and the page the person is on. */
export const SendReport = Command.define('SidebarSendReport', {
  args: { message: Schema.String, attachReplay: Schema.Boolean, locale: Schema.String },
  messages: [Message.ReportSettled],
  execute: ({ message, attachReplay, locale }) =>
    Effect.gen(function* () {
      const pathname = window.location.pathname;
      const kind = yield* pageKind(pathname);
      yield* attempt(() => sendFeedback({ message, context: describePath(pathname, kind), image: heldScreenshot(), attachReplay }));
      yield* toast(translator(locale)('feedback.thanks'), 'info');

      return Message.ReportSettled({ ok: true });
    }).pipe(Effect.catch(() => Effect.succeed(Message.ReportSettled({ ok: false })))),
});

/** Lets go of the screenshot and its preview. */
export const ClearScreenshot = Command.define('SidebarClearScreenshot', {
  args: {},
  messages: [Message.EffectFinished],
  execute: () =>
    Effect.sync(() => {
      clearScreenshot();

      return Message.EffectFinished();
    }),
});
