import { pageOf } from '../../spaceHome/page/rules';
import type { AuthState } from '@shared/contracts';
import { Command, Mount } from 'foldkit/scene';
import { IslandBridge, type IslandInputs } from './bridge';
import { Publish } from './commands';
import { Message as SessionMessage } from '../session/message';
import { Model as SessionModel } from '../session/model';
import { ObserveSession } from '../session/command';
import { Message } from './message';
import type { Location } from './location';
import type { Model } from './model';
import { init } from './update';

export const locationAt = (pathname = '/trash', search = '', hash = ''): Location => ({ pathname, search, hash, key: 'entry-a', state: null });

export const rootAt = (pathname = '/trash', search = '', hash = '', hostSite: string | null = null): Model =>
  init(locationAt(pathname, search, hash), hostSite, 'en', 'en', 'acceptance', false).model;

export const authenticated = (overrides: { sequence?: number; subject?: string; isAdmin?: boolean } = {}) =>
  Message.Session({ message: SessionMessage.Read({ sequence: overrides.sequence ?? 1, state: {
    ...signedInFixture, user: { ...signedInFixture.user, id: overrides.subject ?? 'owner', isAdmin: overrides.isAdmin ?? false },
  } }) });

export const withdrawReporter = (generation = 1) => Message.Session({ message: SessionMessage.Unauthorized({ generation }) });

export const authenticatedAuth = (isAdmin = false): typeof SessionModel.Type => ({ generation: 1, sequence: 1, pending: false,
  phase: { _tag: 'Authenticated', state: { ...signedInFixture, user: { ...signedInFixture.user, isAdmin } } } });

export const observe = (model: Model) => ObserveSession({ generation: model.auth.generation, sequence: model.auth.sequence });

export const islandInputs = (model: Model): IslandInputs => ({
  revision: model.revision, branch: model.branch, routeLifetime: model.routeLifetime,
  route: model.route, location: model.location, locale: model.locale, home: model.child._tag === 'SpaceHome' ? pageOf(model.child.model) : null, auth: model.auth, shell: model.shell,
  subject: model.session?.subject ?? null, isAdmin: model.session?.isAdmin ?? null, reporter: model.session?.reporter ?? null,
});

export const publishInputs = (model: Model) => Publish({ inputs: islandInputs(model) });

export const acknowledgePublication = (model: Model) => Command.resolveAllExact([publishInputs(model), Message.EffectFinished()]);

export const mountApplicationSlots = () => Mount.resolveAll(
  [{ name: 'ReactApplicationRoot' }, Message.EffectFinished()],
  [{ name: 'ReactRouteSlot' }, Message.EffectFinished()],
);

export const nativeSlot = (model: Model) => ({ name: 'NativeRouteSlot', args: {
  lifetime: model.routeLifetime, branch: model.branch, reporter: model.session?.reporter ?? 0, pathname: model.location.pathname,
} });

export const mountNativeSlot = (model: Model) => Mount.resolveAll([nativeSlot(model), Message.EffectFinished()]);

export const signedInFixture = {
  user: { id: 'owner', name: 'Casey', email: 'casey@example.com', isAdmin: false, lang: 'en', createdAt: '2026-08-20T10:00:00.000Z' },
  memberships: {}, signIn: { microsoft: false, bootstrap: false },
} satisfies AuthState;

export const backgroundApiFixtures: Record<string, unknown> = {
  '/api/spaces': { spaces: [] }, '/api/me/stars': { stars: [] },
  '/api/notifications': { items: [], unread: 0 }, '/api/assistant/settings': { runtime: null },
  '/api/assistant/chat': { conversationId: null, title: null, model: null, messages: [] },
  '/api/assistant/conversations': { items: [] },
};
