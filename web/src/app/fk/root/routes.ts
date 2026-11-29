import { Effect, Option, Schema, pipe } from 'effect';
import { Route } from 'foldkit';

export const AppRoute = Route.defineRouteUnion({
  ShareHome: { token: Schema.String },
  SharePage: { token: Schema.String, pageId: Schema.String },
  Invite: { token: Schema.String },
  PublicHome: { mode: Schema.Literals(['host', 'path']), space: Schema.String },
  PublicPage: { mode: Schema.Literals(['host', 'path']), space: Schema.String, id: Schema.String },
  PublicNotFound: {},
  EmptyPublicBranch: {},
  Home: {},
  ImportReport: { jobId: Schema.String },
  SpaceHome: { space: Schema.String },
  Page: { space: Schema.String, id: Schema.String },
  NativeBoard: { space: Schema.String, id: Schema.String },
  Folder: { space: Schema.String, path: Schema.String },
  Graph: { space: Schema.String },
  SpaceSettings: { space: Schema.String },
  Tours: { space: Schema.String },
  AccessAdmin: {},
  AssistantAnalytics: {},
  GeneralAdmin: {},
  Activity: {},
  Trash: {},
  SharedLinks: {},
  OAuthConsent: {},
  Redirect: { url: Schema.String, private: Schema.Boolean },
  NotFound: { space: Schema.optional(Schema.String) },
});

export type AppRoute = typeof AppRoute.Type;

const literal = (value: string) => Route.param(value,
  segment => segment.toLowerCase() === value
    ? Effect.succeed({})
    : Effect.fail(new Route.ParseError({ message: `Expected ${value}` })),
  () => value,
);

const segment = <K extends string>(name: K) => Route.schemaSegment(name, Schema.NonEmptyString);

const alternatives = <A>(...parsers: ReadonlyArray<Route.Parser<A>>): Route.Parser<A> =>
  Route.oneOf(...parsers.map(parser => ({
    parse: (segments: ReadonlyArray<string>, search?: string) => parser.parse(segments, search).pipe(
      Effect.map(([value, remaining]): Route.ParseResult<A> => [
        value, remaining.every(segment => segment === '') ? [] : remaining,
      ]),
    ),
  })));

const shareRoutes = alternatives<AppRoute>(
  pipe(literal('share'), Route.slash(segment('token')), Route.slash(literal('p')),
    Route.slash(segment('pageId')), Route.mapTo(AppRoute.SharePage)),
  pipe(literal('share'), Route.slash(segment('token')), Route.mapTo(AppRoute.ShareHome)),
);

const inviteRoutes = alternatives<AppRoute>(
  pipe(literal('invite'), Route.slash(segment('token')), Route.mapTo(AppRoute.Invite)),
);

const PublicPath = Route.defineRouteUnion({
  Home: { space: Schema.String },
  Page: { space: Schema.String, id: Schema.String },
});

const publicRoutes = alternatives<typeof PublicPath.Type>(
  pipe(literal('public'), Route.slash(segment('space')), Route.slash(literal('p')),
    Route.slash(segment('id')), Route.mapTo(PublicPath.Page)),
  pipe(literal('public'), Route.slash(segment('space')), Route.mapTo(PublicPath.Home)),
);

const HostPath = Route.defineRouteUnion({
  Home: {},
  Page: { id: Schema.String },
  PublicTail: { space: Schema.String, path: Schema.String },
  PublicRoot: { space: Schema.String },
  AppPage: { space: Schema.String, id: Schema.String },
  AppHome: { space: Schema.String },
});

const hostRoutes = alternatives<typeof HostPath.Type>(
  pipe(Route.root, Route.mapTo(HostPath.Home)),
  pipe(literal('p'), Route.slash(segment('id')), Route.mapTo(HostPath.Page)),
  pipe(literal('public'), Route.slash(segment('space')), Route.slash(Route.restString('path')), Route.mapTo(HostPath.PublicTail)),
  pipe(literal('public'), Route.slash(segment('space')), Route.mapTo(HostPath.PublicRoot)),
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(literal('p')),
    Route.slash(segment('id')), Route.mapTo(HostPath.AppPage)),
  pipe(literal('s'), Route.slash(segment('space')), Route.mapTo(HostPath.AppHome)),
);

const PrivatePath = Route.defineRouteUnion({
  Home: {},
  ImportReport: { jobId: Schema.String },
  SpaceHome: { space: Schema.String },
  Page: { space: Schema.String, id: Schema.String },
  NativeBoard: { space: Schema.String, id: Schema.String },
  Folder: { space: Schema.String, path: Schema.String },
  EmptyFolder: { space: Schema.String },
  Graph: { space: Schema.String },
  SpaceSettings: { space: Schema.String },
  Tours: { space: Schema.String },
  AccessAdmin: {},
  AssistantAnalytics: {},
  GeneralAdmin: {},
  Activity: {},
  Trash: {},
  SharedLinks: {},
  OAuthConsent: {},
  Login: {},
  Users: {},
  Spaces: {},
  UnknownSpace: { space: Schema.String, path: Schema.String },
});

const privateRoutes = alternatives<typeof PrivatePath.Type>(
  pipe(Route.root, Route.mapTo(PrivatePath.Home)),
  pipe(literal('import'), Route.slash(segment('jobId')), Route.mapTo(PrivatePath.ImportReport)),
  // STOPGAP: removed when the native board replaces the React BoardCanvas island (ADR 0024)
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(literal('p')),
    Route.slash(segment('id')), Route.slash(literal('native-board')), Route.mapTo(PrivatePath.NativeBoard)),
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(literal('p')),
    Route.slash(segment('id')), Route.mapTo(PrivatePath.Page)),
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(literal('d')),
    Route.slash(Route.restString('path')), Route.mapTo(PrivatePath.Folder)),
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(literal('d')), Route.mapTo(PrivatePath.EmptyFolder)),
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(literal('graph')), Route.mapTo(PrivatePath.Graph)),
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(literal('settings')), Route.mapTo(PrivatePath.SpaceSettings)),
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(literal('tours')), Route.mapTo(PrivatePath.Tours)),
  pipe(literal('s'), Route.slash(segment('space')), Route.mapTo(PrivatePath.SpaceHome)),
  pipe(literal('admin'), Route.slash(literal('access')), Route.mapTo(PrivatePath.AccessAdmin)),
  pipe(literal('admin'), Route.slash(literal('assistant')), Route.mapTo(PrivatePath.AssistantAnalytics)),
  pipe(literal('admin'), Route.slash(literal('general')), Route.mapTo(PrivatePath.GeneralAdmin)),
  pipe(literal('admin'), Route.slash(literal('activity')), Route.mapTo(PrivatePath.Activity)),
  pipe(literal('admin'), Route.slash(literal('users')), Route.mapTo(PrivatePath.Users)),
  pipe(literal('admin'), Route.slash(literal('spaces')), Route.mapTo(PrivatePath.Spaces)),
  pipe(literal('trash'), Route.mapTo(PrivatePath.Trash)),
  pipe(literal('shared-links'), Route.mapTo(PrivatePath.SharedLinks)),
  pipe(literal('login'), Route.mapTo(PrivatePath.Login)),
  pipe(literal('oauth'), Route.slash(literal('consent')), Route.mapTo(PrivatePath.OAuthConsent)),
  pipe(literal('s'), Route.slash(segment('space')), Route.slash(Route.restString('path')), Route.mapTo(PrivatePath.UnknownSpace)),
);

const segmentsOf = (pathname: string): string[] => {
  const raw = pathname.split('/').slice(1);

  if (raw.every(segment => segment === '')) return [];

  try { return raw.map(segment => decodeURIComponent(segment).replace(/%2F/g, '/')); }
  catch { return raw.map(segment => segment.replace(/%2F/g, '/')); }
};

const match = <A>(parser: Route.Parser<A>, segments: string[]): A | undefined =>
  Option.getOrUndefined(Effect.runSync(Effect.option(parser.parse(segments))))?.[0];

const branchFor = (pathname: string, hostSite: string | null): 'share' | 'invite' | 'host' | 'public' | 'private' => {
  const capability = pathname.startsWith('/share/') ? 'share' : pathname.startsWith('/invite/') ? 'invite' : null;

  if (hostSite) return capability ?? 'host';

  if (capability) return capability;

  return pathname === '/public' || pathname.startsWith('/public/') ? 'public' : 'private';
};

export const routeFor = (pathname: string, search: string, hash: string, hostSite: string | null): AppRoute => {
  const branch = branchFor(pathname, hostSite);
  const segments = segmentsOf(pathname);

  if (branch === 'share') return match(shareRoutes, segments) ?? AppRoute.EmptyPublicBranch();

  if (branch === 'invite') return match(inviteRoutes, segments) ?? AppRoute.EmptyPublicBranch();

  if (branch === 'host' && hostSite) {
    const route = match(hostRoutes, segments);

    if (!route) return AppRoute.Redirect({ url: '/', private: false });
    const suffix = search + hash;

    return HostPath.match<AppRoute>(route, {
      Home: () => AppRoute.PublicHome({ mode: 'host', space: hostSite }),
      Page: ({ id }) => AppRoute.PublicPage({ mode: 'host', space: hostSite, id }),
      PublicTail: ({ space, path }) => AppRoute.Redirect({ url: space === hostSite ? `/${path}${suffix}` : '/', private: false }),
      PublicRoot: ({ space }) => AppRoute.Redirect({ url: space === hostSite ? `/${suffix}` : '/', private: false }),
      AppPage: ({ space, id }) => AppRoute.Redirect({ url: space === hostSite ? `/p/${encodeURIComponent(id)}${suffix}` : '/', private: false }),
      AppHome: ({ space }) => AppRoute.Redirect({ url: space === hostSite ? `/${suffix}` : '/', private: false }),
    });
  }

  if (branch === 'public') {
    const route = match(publicRoutes, segments);

    if (!route) return AppRoute.PublicNotFound();

    return PublicPath.match<AppRoute>(route, {
      Home: ({ space }) => AppRoute.PublicHome({ mode: 'path', space }),
      Page: ({ space, id }) => AppRoute.PublicPage({ mode: 'path', space, id }),
    });
  }

  const route = match(privateRoutes, segments);

  if (!route) return AppRoute.NotFound({});

  return PrivatePath.match<AppRoute>(route, {
    Home: () => AppRoute.Home(),
    ImportReport: ({ jobId }) => AppRoute.ImportReport({ jobId }),
    SpaceHome: ({ space }) => AppRoute.SpaceHome({ space }),
    Page: ({ space, id }) => AppRoute.Page({ space, id }),
    NativeBoard: ({ space, id }) => AppRoute.NativeBoard({ space, id }),
    Folder: ({ space, path }) => AppRoute.Folder({ space, path }),
    EmptyFolder: ({ space }) => AppRoute.Folder({ space, path: '' }),
    Graph: ({ space }) => AppRoute.Graph({ space }),
    SpaceSettings: ({ space }) => AppRoute.SpaceSettings({ space }),
    Tours: ({ space }) => AppRoute.Tours({ space }),
    AccessAdmin: () => AppRoute.AccessAdmin(),
    AssistantAnalytics: () => AppRoute.AssistantAnalytics(),
    GeneralAdmin: () => AppRoute.GeneralAdmin(),
    Activity: () => AppRoute.Activity(),
    Trash: () => AppRoute.Trash(),
    SharedLinks: () => AppRoute.SharedLinks(),
    OAuthConsent: () => AppRoute.OAuthConsent(),
    Login: () => AppRoute.Redirect({ url: '/', private: true }),
    Users: () => AppRoute.Redirect({ url: '/admin/access?tab=people', private: true }),
    Spaces: () => AppRoute.Redirect({ url: '/admin/access?tab=spaces', private: true }),
    UnknownSpace: ({ space }) => AppRoute.NotFound({ space }),
  });
};
