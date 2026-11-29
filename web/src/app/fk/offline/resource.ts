import { Effect, Option, Schema } from 'effect';
import { ManagedResource } from 'foldkit';
import type { SessionResources } from '../session/resources';
import type { IslandBridge } from '../root/bridge';
import { Message } from '../root/message';
import type { Model } from '../root/model';

const Activity = ManagedResource.tag<{ stop: () => Promise<void> } | null>()('OfflineActivity');

export function offlineResources(resources: SessionResources, bridge: IslandBridge) {
  return ManagedResource.make<Model, Message>()(entry => ({
    offline: entry(Schema.Option(Schema.Struct({ generation: Schema.Number })), {
      resource: Activity,
      modelToMaybeRequirements: model => {
        const shell = ['SpaceHome', 'Page', 'NativeBoard', 'Folder', 'Graph', 'SpaceSettings'].includes(model.route._tag);

        return shell && model.session ? Option.some({ generation: model.session.reporter }) : Option.none();
      },
      acquire: ({ generation }) => Effect.sync(() => {
        if (!bridge.isOfflineCurrent(generation) || !resources.isCurrent(generation)) return null;

        return resources.offline.open(generation, resources.client(generation));
      }),
      release: activity => activity ? Effect.promise(() => activity.stop()) : Effect.void,
      onAcquired: () => Message.EffectFinished(),
      onReleased: () => Message.EffectFinished(),
      onAcquireError: () => Message.EffectFinished(),
    }),
  }));
}
