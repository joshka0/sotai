import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { InviteOrigin, IslandInputs } from './bridge';
import { NavigationRequest, writeNavigation } from './location';
import { Message } from './message';
import { finishNavigation, isNavigationPending } from './navigation';
import { RootBridge } from './services';
import { cycleTheme } from '../../settingsStore';

export const Publish = Command.define('PublishIslandInputs', {
  args: { inputs: IslandInputs },
  messages: [Message.EffectFinished],
  execute: ({ inputs }) => Effect.flatMap(RootBridge, bridge => Effect.sync(() => bridge.publish(inputs)))
    .pipe(Effect.as(Message.EffectFinished())),
});

export const CycleTheme = Command.define('CycleTheme', {
  args: {},
  messages: [Message.EffectFinished],
  execute: () => Effect.sync(() => { cycleTheme(); return Message.EffectFinished(); }),
});

export const Retire = Command.define('RetireRouteLifetime', {
  args: { lifetime: Schema.Number },
  messages: [Message.EffectFinished],
  execute: ({ lifetime }) => Effect.flatMap(RootBridge, bridge => Effect.sync(() => bridge.retire(lifetime)))
    .pipe(Effect.as(Message.EffectFinished())),
});

export const Navigate = Command.define('NavigateApplication', {
  args: { request: NavigationRequest, id: Schema.NullOr(Schema.Number), lifetime: Schema.NullOr(Schema.Number) },
  messages: [Message.LocationChanged, Message.EffectFinished],
  execute: ({ request, id, lifetime }) => Effect.flatMap(RootBridge, bridge => Effect.sync(() => {
    if (id !== null && !isNavigationPending(id)) return Message.EffectFinished();
    if (lifetime !== null && !bridge.isCurrent(lifetime)) return Message.EffectFinished();
    try {
      if (request._tag !== 'Go') bridge.prepareNavigation(new URL(request.url, window.location.href).pathname);
      const location = writeNavigation(request);
      if (id !== null) finishNavigation(id);
      return location ? Message.LocationChanged({ location }) : Message.EffectFinished();
    } catch (error) {
      if (id !== null) finishNavigation(id, error);
      throw error;
    }
  })),
});

export const LeaveDocument = Command.define('LeaveDocument', {
  args: { url: Schema.String, lifetime: Schema.Number },
  messages: [Message.EffectFinished],
  execute: ({ url, lifetime }) => Effect.flatMap(RootBridge, bridge => Effect.sync(() => {
    if (bridge.isCurrent(lifetime)) window.location.assign(url);
    return Message.EffectFinished();
  })),
});

export const NavigateInvite = Command.define('NavigateAcceptedInvite', {
  args: { origin: InviteOrigin, url: Schema.String },
  messages: [Message.InviteNavigated, Message.EffectFinished],
  execute: ({ origin, url }) => Effect.flatMap(RootBridge, bridge => Effect.sync(() => {
    const generation = bridge.inviteGeneration(origin);
    if (generation === null) return Message.EffectFinished();
    bridge.prepareNavigation(new URL(url, window.location.href).pathname);
    const location = writeNavigation(NavigationRequest.Replace({ url, state: null, preserveState: false }));
    return location ? Message.InviteNavigated({ generation, location }) : Message.EffectFinished();
  })),
});
