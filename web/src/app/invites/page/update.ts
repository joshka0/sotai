import { type Command } from 'foldkit';
import { Accept, LoadInvite } from './command';
import { Message } from './message';
import { type Model, type SessionRef } from './model';
import { busy, canSubmit, emailOf } from './rules';

/** What this screen asks of the root: the navigation after an accepted invite, and the sign out. The root checks the session first. */
export type Out =
  | Readonly<{ _tag: 'Accepted'; session: SessionRef; userId: string; url: string }>
  | Readonly<{ _tag: 'SignOut' }>;

export type Result = Readonly<{ model: Model; commands?: ReadonlyArray<Command.Command<Message>>; outs?: ReadonlyArray<Out> }>;

export const init = (token: string): Result => ({
  model: { token, invite: { _tag: 'Loading' }, name: '', username: '', email: '', passwordReady: false, accept: { _tag: 'Idle' } },
  commands: [LoadInvite({ token })],
});

const ready = (model: Model) => model.invite._tag === 'Ready';

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  LoadedInvite: ({ invite }) => ({ model: { ...model, invite } }),
  ChangedName: ({ value }) => ({ model: { ...model, name: value } }),
  ChangedUsername: ({ value }) => ({ model: { ...model, username: value } }),
  ChangedEmail: ({ value }) => ({ model: { ...model, email: value } }),
  ChangedPassword: ({ ready: passwordReady }) => ({ model: { ...model, passwordReady } }),
  SubmittedForm: ({ session }) => !ready(model) || busy(model) || !canSubmit(model) ? { model } : {
    model: { ...model, accept: { _tag: 'Pending' } },
    commands: [Accept({ token: model.token, name: model.name, email: emailOf(model), username: model.username, session })],
  },
  PressedSignOut: () => ({ model, outs: [{ _tag: 'SignOut' }] }),
  Accepted: ({ session, userId, url }) => {
    if (model.accept._tag !== 'Pending') return { model };

    return {
      model: { ...model, accept: userId === null ? { _tag: 'Idle' } : { _tag: 'Done' } },
      outs: userId === null ? [] : [{ _tag: 'Accepted', session, userId, url }],
    };
  },
  FailedAccept: ({ failure }) => model.accept._tag === 'Pending' ? { model: { ...model, accept: { _tag: 'Failed', failure } } } : { model },
  EffectFinished: () => ({ model }),
});
