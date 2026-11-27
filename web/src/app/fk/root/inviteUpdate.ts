import { Command, type Update } from 'foldkit';
import { Message as InviteMessage } from '../../invites/page/message';
import { type Visitor } from '../../invites/page/model';
import { ResetTheme } from '../../invites/page/command';
import { init as initInvite, update as updateInvite } from '../../invites/page/update';
import { RequestLogout } from '../session/logout';
import { matchesInvite } from './bridge';
import { NavigateInvite } from './commands';
import { Message } from './message';
import { type Model } from './model';
import { type Resources } from './update';

type Result = Update.Return<Model, Message, Resources>;

/**
 * Folds one result of the invite screen into the root. The route is public, so its commands carry no session: a late
 * answer is dropped here, because the route lifetime that sent it has ended. The root, not the screen, decides whether
 * an accepted invite may navigate: only while the session that pressed the button is still the open one.
 */
const inviteResult = (model: Model, lifetime: number, result: ReturnType<typeof updateInvite>): Result => {
  const next: Model = { ...model, child: { _tag: 'Invite', lifetime, model: result.model } };

  const commands: Array<NonNullable<Result['commands']>[number]> = (result.commands ?? []).map(command =>
    Command.mapMessage(command, (message: InviteMessage): Message => Message.Invite({ lifetime, message })));

  for (const out of result.outs ?? []) {
    if (out._tag === 'SignOut') {
      if (next.auth.phase._tag === 'Authenticated') commands.push(Command.mapMessage(RequestLogout({ generation: next.auth.generation }), (message): Message => Message.Session({ message })));
      continue;
    }

    const origin = { generation: out.session.generation, phase: out.session.phase, lifetime, userId: out.userId };

    if (!matchesInvite(next, origin)) continue;
    commands.push(NavigateInvite({ origin, url: out.url }));
    commands.push(Command.mapMessage(ResetTheme(), (): Message => Message.EffectFinished()));
  }

  return { model: next, commands };
};

export const beginInvite = (model: Model, lifetime: number): Result =>
  model.route._tag === 'Invite' ? inviteResult(model, lifetime, initInvite(model.route.token)) : { model };

export const inviteMessage = (model: Model, lifetime: number, message: InviteMessage): Result =>
  model.child._tag === 'Invite' && model.child.lifetime === lifetime
    ? inviteResult(model, lifetime, updateInvite(model.child.model, message)) : { model };

/** The root session as the invite screen sees the visitor. */
export const visitorOf = (model: Model): Visitor => {
  const phase = model.auth.phase;

  if (phase._tag === 'Retiring' && phase.reason === 'Logout') return { _tag: 'SigningOut' };

  if (phase._tag === 'Checking' || phase._tag === 'Retiring') return { _tag: 'Waiting' };
  const session = { generation: model.auth.generation, phase: phase._tag };

  return phase._tag === 'Authenticated' ? { _tag: 'SignedIn', session, name: phase.state.user.name } : { _tag: 'Guest', session };
};

