import { Effect, Layer } from 'effect';
import { Port, Runtime, Subscription } from 'foldkit';
import { ImportJobs } from '../../onboarding/importReport/importJobs';
import { SessionApi } from '../api/session';
import { TrashApi } from '../api/trash';
import { EventEffects } from '../events/command';
import { SessionObservers, SessionRetirement } from '../session/command';
import { SessionResources } from '../session/resources';
import { TrashEffects } from '../uiEffects';
import { IslandBridge } from '../root/bridge';
import { islandInputs } from '../root/acceptance.steps';
import { Message } from '../root/message';
import { Model, type Model as RootModel } from '../root/model';
import { RootBridge } from '../root/services';
import { update } from '../root/update';
import { makeView } from '../root/view';

let nextId = 0;
// The test replaces the unrelated React island at its mount boundary. All
// native frames, slots, header, presence and resize mounts use the shipped view.
export function mountNativeRoot(container: HTMLElement, initial: RootModel) {
  const previousUrl = location.href; window.history.replaceState(null, '', initial.location.pathname);
  if (!container.id) container.id = `native-shell-root-${++nextId}`;
  const bridge = new IslandBridge(); const session = new SessionResources(() => {});
  const inbound = Port.inbound(Message); const ports = { inbound: { message: inbound } };
  const resources = Layer.mergeAll(Layer.succeed(RootBridge, bridge), ImportJobs.layer, TrashApi.layer, SessionApi.layer,
    Layer.succeed(SessionObservers, { observe: () => {} }),
    Layer.succeed(SessionRetirement, { release: () => Effect.void, retryPrevious: () => Effect.void }),
    Layer.succeed(EventEffects, { apply: () => {} }),
    Layer.succeed(TrashEffects, { toast: () => Effect.void, invalidate: () => Effect.void }));
  let current = initial; bridge.observe(initial); bridge.publish(islandInputs(initial));
  const view = makeView(bridge, session, 'native-shell-acceptance');
  const handle = Runtime.embed(Runtime.makeElement({ Model, init: () => ({ model: initial }),
    update: (model, message) => { const result = update(model, message); current = result.model; bridge.observe(current); return result; },
    view: (model, h) => view(model, h).body,
    subscriptions: Subscription.make<RootModel, Message>()(() => ({ input: Port.subscriptionEntry(inbound, value => value) })),
    resources, ports, container,
  }));
  bridge.bind(event => handle.ports.message.send(Message.Bridge({ event })));
  return { bridge, state: () => current, send: (message: Message) => handle.ports.message.send(message),
    dispose: () => { handle.dispose(); bridge.dispose(); window.history.replaceState(null, '', previousUrl); } };
}
