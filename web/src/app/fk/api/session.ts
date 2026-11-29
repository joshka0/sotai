import { currentSessionPrincipal } from '../session/unauthorized';
import { fetchWithPrincipal } from '../../principalFetch';
import { principalDeclaration } from '@shared/expectedPrincipal';
import { Context, Effect, Layer, Schema } from 'effect';
import { hintIdSchema, spaceAccessRoleSchema, uiLanguageSchema, userSchema, type AuthState, type User } from '@shared/contracts';
import { visitorHeaders } from '../../../analytics';
import { request } from '../../api-request';
import { authCall, authClient } from '../../auth/authClient';

export const SessionUser = Schema.Struct({
  id: Schema.String,
  email: Schema.String,
  name: Schema.String,
  isAdmin: Schema.Boolean,
  disabled: Schema.optional(Schema.Boolean),
  createdAt: Schema.String,
  lang: Schema.optional(Schema.Literals(uiLanguageSchema.options)),
  username: Schema.optional(Schema.NullOr(Schema.String)),
  dismissedHints: Schema.optional(Schema.mutable(Schema.Array(Schema.Literals(hintIdSchema.options)))),
  isSystem: Schema.optional(Schema.Boolean),
}) satisfies Schema.Schema<User>;

export const SessionState = Schema.Struct({
  user: Schema.NullOr(SessionUser),
  memberships: Schema.Record(Schema.String, Schema.Literals(spaceAccessRoleSchema.options)),
  instanceLanguage: Schema.optional(Schema.Literals(uiLanguageSchema.options)),
  signIn: Schema.Struct({ microsoft: Schema.Boolean, bootstrap: Schema.Boolean }),
  demo: Schema.optional(Schema.Struct({
    accounts: Schema.mutable(Schema.Array(Schema.Struct({
      email: Schema.String, password: Schema.String, name: Schema.String,
      role: Schema.String, description: Schema.String,
    }))),
    resetHours: Schema.NullOr(Schema.Number),
  })),
  analytics: Schema.optional(Schema.Struct({ key: Schema.String, host: Schema.String })),
  sentry: Schema.optional(Schema.Struct({
    dsn: Schema.String, environment: Schema.String, release: Schema.optional(Schema.String),
    tracesSampleRate: Schema.Number,
    replay: Schema.optional(Schema.Struct({
      enabled: Schema.Boolean, sessionSampleRate: Schema.Number, onErrorSampleRate: Schema.Number,
    })),
  })),
}) satisfies Schema.Schema<AuthState>;

export class SessionRequestFailed extends Schema.TaggedError<SessionRequestFailed>()('SessionRequestFailed', {
  cause: Schema.Unknown,
}) {}

export class SessionResponseInvalid extends Schema.TaggedError<SessionResponseInvalid>()('SessionResponseInvalid', {}) {}

export class PreviousReleaseFailed extends Schema.TaggedError<PreviousReleaseFailed>()('PreviousReleaseFailed', {
  cause: Schema.Unknown,
}) {}

export function makeSignOut(): (generation: number) => Promise<void> {
  const operations = new Map<number, Promise<void>>();

  return generation => {
    let operation = operations.get(generation);

    if (!operation) {
      const expected = principalDeclaration(currentSessionPrincipal() ?? null);
      operation = authCall(authClient.signOut({ fetchOptions: {
        customFetchImpl: (input, init) => fetchWithPrincipal(input, init, () => expected), retry: 0,
      } })).then(() => undefined);
      operations.set(generation, operation);
    }

    return operation;
  };
}

export class SessionApi extends Context.Service<SessionApi, {
  read: () => Effect.Effect<typeof SessionState.Type, SessionRequestFailed | SessionResponseInvalid | PreviousReleaseFailed>;
  signOut: (generation: number) => Effect.Effect<void, SessionRequestFailed>;
}>()('sotai/fk/SessionApi') {
  static make(waitForPrevious: () => Promise<void> = () => Promise.resolve(), signOut = makeSignOut()) {
    return Layer.succeed(SessionApi, SessionApi.of({
    read: () => Effect.gen(function* () {
      yield* Effect.tryPromise({ try: waitForPrevious, catch: cause => new PreviousReleaseFailed({ cause }) });

      const response = yield* Effect.tryPromise({
        try: signal => request<unknown>('/api/auth/state', { headers: visitorHeaders(), signal }, { session: false }),
        catch: cause => new SessionRequestFailed({ cause }),
      });

      const state = yield* Schema.decodeUnknownEffect(SessionState)(response).pipe(
        Effect.mapError(() => new SessionResponseInvalid()),
      );

      if (!state.user) return state;
      const user = userSchema.safeParse(state.user);

      if (!user.success) return yield* new SessionResponseInvalid();

      return { ...state, user: user.data };
    }),
    signOut: generation => Effect.tryPromise({
      try: () => signOut(generation),
      catch: cause => new SessionRequestFailed({ cause }),
    }),
    }));
  }
  static readonly layer = SessionApi.make();
}
