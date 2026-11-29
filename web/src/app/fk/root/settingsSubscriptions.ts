import { resolveSpaceRole } from '../../auth/roles';
import { Dom, Subscription } from 'foldkit';
import { Schema, Stream } from 'effect';
import { Message as SettingsMessage } from '../../settings/page/message';
import { Role, type Model as SettingsModel } from '../../settings/page/model';
import { appearanceStream, homeStream, publicationStream, spacesStream } from '../../settings/page/observers';
import { anyDirty, screenOf } from '../../settings/page/rules';
import { parseTab } from '../../settings/appearanceLogic';
import type { SessionResources } from '../session/resources';
import { Message } from './message';
import { type Model } from './model';
import { scopedStream } from './scopedStream';

const Where = Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, space: Schema.String });

type Current = Readonly<{ generation: number; lifetime: number; settings: SettingsModel }>;

const currentOf = (model: Model): Current | null =>
  model.session && model.child._tag === 'SpaceSettings'
    ? { generation: model.session.reporter, lifetime: model.child.lifetime, settings: model.child.model }
    : null;

/** The observers of the settings page. Each one runs while its need holds, under the session's lease, and tells the screen of its own route lifetime. */
export const settingsSubscriptions = (resources: SessionResources) =>
  Subscription.make<Model, Message>()((entry) => {
    const toSettings =
      (lifetime: number) =>
      (message: SettingsMessage): Message =>
        Message.SpaceSettings({ lifetime, message });

    const where = (model: Model, wanted: (settings: SettingsModel) => boolean) => {
      const current = currentOf(model);

      return {
        current: current && wanted(current.settings) ? { generation: current.generation, lifetime: current.lifetime, space: current.settings.space } : null,
      };
    };

    /** The files are read only for a viewer the page is shown to: nobody else asks the server for them. */
    const stream =
      (open: (client: ReturnType<SessionResources['client']>, space: string) => Stream.Stream<SettingsMessage>) =>
      ({ current }: { current: typeof Where.Type | null }) =>
        current && resources.isCurrent(current.generation)
          ? scopedStream(
              resources,
              current.generation,
              open(resources.client(current.generation), current.space).pipe(Stream.map(toSettings(current.lifetime))),
            )
          : Stream.empty;

    return {
      settingsSpaces: entry(
        { current: Schema.NullOr(Where) },
        {
          modelToDependencies: (model) => where(model, () => true),
          dependenciesToStream: stream(spacesStream),
        },
      ),
      settingsData: entry(
        { current: Schema.NullOr(Where) },
        {
          modelToDependencies: (model) => where(model, (settings) => screenOf(settings) === 'Page'),
          dependenciesToStream: stream((client, space) => Stream.merge(appearanceStream(client, space), publicationStream(client, space))),
        },
      ),
      settingsHome: entry(
        { current: Schema.NullOr(Where) },
        {
          modelToDependencies: (model) =>
            where(model, (settings) => screenOf(settings) === 'Page' && parseTab(new URLSearchParams(model.location.search).get('tab')) === 'pdf'),
          dependenciesToStream: stream(homeStream),
        },
      ),
      settingsRole: entry(
        { current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number, role: Schema.NullOr(Role) })) },
        {
          modelToDependencies: (model) => {
            const current = currentOf(model);
            const phase = model.auth.phase;

            return {
              current:
                current && phase._tag === 'Authenticated'
                  ? {
                      generation: current.generation,
                      lifetime: current.lifetime,
                      role: resolveSpaceRole(phase.state.memberships, undefined, current.settings.space) ?? null,
                    }
                  : null,
            };
          },
          dependenciesToStream: ({ current }) =>
            current && resources.isCurrent(current.generation)
              ? scopedStream(
                  resources,
                  current.generation,
                  Stream.make(SettingsMessage.ChangedRole({ role: current.role })).pipe(Stream.map(toSettings(current.lifetime))),
                )
              : Stream.empty,
        },
      ),
      settingsUnload: entry(
        { current: Schema.NullOr(Schema.Struct({ generation: Schema.Number, lifetime: Schema.Number })) },
        {
          modelToDependencies: (model) => {
            const current = currentOf(model);

            return {
              current:
                current && screenOf(current.settings) === 'Page' && anyDirty(current.settings)
                  ? { generation: current.generation, lifetime: current.lifetime }
                  : null,
            };
          },
          // Closing or reloading the tab with unsaved edits asks first. Leaving the page inside the app does not.
          dependenciesToStream: ({ current }) =>
            current && resources.isCurrent(current.generation)
              ? scopedStream(
                  resources,
                  current.generation,
                  Dom.streamFromEvent({
                    target: () => window,
                    type: 'beforeunload',
                    mapEvent: (event) => {
                      event.preventDefault();

                      return toSettings(current.lifetime)(SettingsMessage.EffectFinished());
                    },
                  }),
                )
              : Stream.empty,
        },
      ),
    };
  });
