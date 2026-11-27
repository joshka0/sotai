import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { authorization } from '../../authorization';
import { attempt } from '../../fk/attempt';
import { NavigationEffect } from '../../fk/uiEffects';
import { QueryStore } from '../../sidebar/page/store';
import { Message } from './message';

/** Every query of the session reads again after a write, as the React actions did. A failure of any step is the write's error. */
const refreshed = Effect.flatMap(QueryStore, store => attempt(() => store.client().invalidateQueries()));

/** The text of the error is the one the server sent, as the React actions showed it. */
const failed = (error: unknown) => Effect.succeed(Message.WriteFailed({ text: error instanceof Error ? error.message : String(error) }));

export const CreateFolder = Command.define('CreateFolder', {
  args: { parent: Schema.String, name: Schema.String, restricted: Schema.Boolean },
  messages: [Message.CreatedFolder, Message.WriteFailed],
  execute: ({ parent, name, restricted }) => attempt(() => authorization.createFolder(parent, name, restricted)).pipe(
    Effect.flatMap(() => refreshed), Effect.as(Message.CreatedFolder()), Effect.catch(failed)),
});

export const MoveFolder = Command.define('MoveFolder', {
  args: { id: Schema.String, destination: Schema.String },
  messages: [Message.Moved, Message.WriteFailed],
  execute: ({ id, destination }) => attempt(() => authorization.move(id, destination)).pipe(
    Effect.flatMap(() => refreshed), Effect.as(Message.Moved()), Effect.catch(failed)),
});

export const DeleteFolder = Command.define('DeleteFolder', {
  args: { id: Schema.String },
  messages: [Message.Deleted, Message.WriteFailed],
  execute: ({ id }) => attempt(() => authorization.remove(id)).pipe(
    Effect.flatMap(() => refreshed), Effect.as(Message.Deleted()), Effect.catch(failed)),
});

/** The retry of a failed tree: it reads the query again, and the observer reports the new state. */
export const RetryTree = Command.define('RetryFolderTree', {
  args: { space: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ space }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().refetchQueries({ queryKey: ['tree', space], exact: true }))).pipe(
    Effect.orDie, Effect.as(Message.EffectFinished())),
});

export const Navigate = Command.define('NavigateFolder', {
  args: { url: Schema.String },
  messages: [Message.NavigationSent],
  execute: ({ url }) => Effect.flatMap(NavigationEffect, service => service.navigate(url)).pipe(Effect.as(Message.NavigationSent())),
});
