/** Pure port of authz/kernel/sessions.bend. */
import type * as T from './types.js';
import * as Views from './views.js';
import * as Commands from './commands.js';

export function atTime(req: T.Request, now: number): T.Request {
  if (req.$ === 'Request') {
    const subject = req.subject;
    const link = req.link;

    return { $: 'Request', subject: subject, now: now, link: link };
  }

  throw new Error('Unreachable Bend pattern');
}

export function refresh(state: T.State, now: number, sessions: T.LiveSession[]): T.LiveSession[] {
  return sessions.map(h => ({ $: 'LiveSession', request: atTime(h.request, now), resource: h.resource, rank: Views.recheck(state, atTime(h.request, now), h.resource) }));
}

export function liveFinish(sessions: T.LiveSession[], now: number, result: T.Outcome): T.LiveOutcome {
  if (result.$ === 'Accepted') {
    const s = result.state;

    return { $: 'AcceptedLive', state: s, sessions: refresh(s, now, sessions) };
  }

  if (result.$ === 'Rejected') {
    const reason = result.reason;

    return { $: 'RejectedLive', reason: reason, sessions: sessions };
  }

  throw new Error('Unreachable Bend pattern');
}

export function applyLive(state: T.State, actor: T.Actor, cmd: T.Command, now: number, sessions: T.LiveSession[]): T.LiveOutcome {
  return liveFinish(sessions, now, Commands.apply(state, actor, cmd, now));
}
// The server invokes tick at every pending link deadline, even without commands.

export function tick(state: T.State, now: number, sessions: T.LiveSession[]): T.LiveSession[] {
  return refresh(state, now, sessions);
}
