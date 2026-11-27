import { productName } from '../theme/index.js';
/**
 * The Better Auth instance: sign-in, sessions, personal access tokens, Entra
 * SSO and the OAuth authorization server for /mcp, all in this process and
 * on Sotai's own PostgreSQL pool.
 *
 * Data model. Better Auth's `user` is Sotai's `users` table, so `users.id`
 * (uuid, referenced by about thirty tables) stays the user id. Sotai's own
 * columns (`is_admin`, `disabled`, `lang`, `username`, `is_system`) are
 * additional fields that no sign-in endpoint accepts as input. Every other
 * model lives in a table that migration 050 creates. Better Auth speaks
 * camelCase; Kysely's CamelCasePlugin maps it to the snake_case columns.
 *
 * Policy, in one place each:
 *   - Who may sign up with a password: `user.validateUserInfo`, through
 *     signupPolicy.ts (an invitation, or the bootstrap address once).
 *   - Which Entra tenants may sign in: the same hook (the `tid` claim).
 *   - No automatic account linking: a sign-in never adds an identity to an
 *     existing account (`accountLinking.disableImplicitLinking`).
 *   - Explicit linking: a signed-in user links a Microsoft identity to their
 *     own account through `/link-social` (microsoftSignIn.ts: the redirect
 *     flow to Entra only), and the same hook decides at the callback
 *     (signupPolicy.ts `admitMicrosoftLink`). Nothing unlinks.
 *   - Disabled and system accounts get no session:
 *     `databaseHooks.session.create.before`.
 *   - Sign-out ends that session's sockets: `databaseHooks.session.delete.after`.
 */
import { betterAuth } from 'better-auth';
import { APIError, createAuthEndpoint, createAuthMiddleware } from 'better-auth/api';
import type { BetterAuthPlugin, BetterAuthOptions } from 'better-auth';
import { apiKey } from '@better-auth/api-key';
import { mcp } from '@better-auth/mcp';
import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { getOAuthProviderApi } from '@better-auth/oauth-provider';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import type { Pool } from 'pg';
import { z } from 'zod';
import { getPool, activeTransactionClient } from '../db/pool.js';
import { kyselyAdapter } from '@better-auth/kysely-adapter';
import { personalDataAdapter } from './personalDataAdapter.js';
import { entraPlugin } from './microsoftSignIn.js';
import { authConfig, ENTRA_PROVIDER_ID, type AuthConfig } from './config.js';
import { closeSessionConnections } from './liveConnections.js';
import { admitEntraIdentity, admitMicrosoftLink, admitPasswordSignup } from './signupPolicy.js';
import { currentSignupState } from './signupState.js';
import { admit } from '../authorization/admission.js';
import * as authorization from '../authorization/store.js';

/** Prefix of a personal access token. Shown to the user, kept for recognisability (secret scanners, docs). */
export const PAT_PREFIX = 'sotai_pat_';
/** Prefixes of the opaque MCP OAuth tokens. Not stored: Better Auth strips them before it hashes the token. */
export const MCP_ACCESS_TOKEN_PREFIX = 'sotai_oat_';
export const MCP_REFRESH_TOKEN_PREFIX = 'sotai_ort_';
/** OAuth scopes. `read` is always granted; `write` lets the agent change content; `offline_access` gets a refresh token. */
export const MCP_SCOPES = ['read', 'write', 'offline_access'] as const;

/** The client IP that the Fastify mount computed (TRUST_PROXY rules), forwarded under a header no client can set. */
export const CLIENT_IP_HEADER = 'x-sotai-client-ip';

function mcpOptions(config: AuthConfig) {
  return {
    loginPage: '/login',
    consentPage: '/oauth/consent',
    resource: config.mcpResource,
    scopes: [...MCP_SCOPES],
    // Opaque access tokens, looked up in the database on every request: revoking a
    // connection, or a reused refresh token, ends its access tokens at once.
    disableJwtPlugin: true,
    // MCP clients register themselves (RFC 7591) or present a metadata document (CIMD).
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    clientRegistrationDefaultApplicationType: 'infer' as const,
    // A rotated refresh token presented again is theft: refuse it and end the grant.
    refreshTokenReuseInterval: 0,
    prefix: { opaqueAccessToken: MCP_ACCESS_TOKEN_PREFIX, refreshToken: MCP_REFRESH_TOKEN_PREFIX },
    schema: {
      oauthClient: { modelName: 'oauthClients' },
      oauthResource: { modelName: 'oauthResources' },
      oauthClientResource: { modelName: 'oauthClientResources' },
      oauthRefreshToken: { modelName: 'oauthRefreshTokens' },
      oauthAccessToken: { modelName: 'oauthAccessTokens' },
      oauthConsent: { modelName: 'oauthConsents' },
    },
  };
}

export interface McpTokenGrant {
  accessTokenId: string;
  userId: string;
  clientId: string;
  connectionId: string;
  scopes: string[];
}

export interface McpConnectionRow {
  id: string;
  clientId: string;
  clientName: string | null;
  redirectUris: string[];
  scopes: string[];
  createdAt: Date;
  updatedAt: Date | null;
}

interface StoredAccessToken {
  id: string;
  clientId: string | null;
  userId: string | null;
  scopes: string[] | null;
  resources: string[] | null;
  expiresAt: Date | null;
  revoked: Date | null;
  confirmation: unknown;
}

interface StoredClient {
  clientId: string;
  name: string | null;
  redirectUris: string[] | null;
  disabled: boolean | null;
}

interface StoredConsent {
  id: string;
  clientId: string;
  userId: string;
  scopes: string[] | null;
  createdAt: Date;
  updatedAt: Date | null;
}

/**
 * Sotai's own server-only endpoints over the OAuth provider's data. SERVER_ONLY
 * endpoints have no HTTP route; only `auth.api.*` reaches them.
 */
function sotaiMcpPlugin(options: ReturnType<typeof mcpOptions>) {
  return {
    id: 'sotai-mcp',
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === '/oauth2/token',
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as Record<string,unknown> | undefined;
            const raw = body?.refresh_token;
            if (body?.grant_type !== 'refresh_token' || typeof raw !== 'string' || !raw.startsWith(MCP_REFRESH_TOKEN_PREFIX)) return;
            const stored = await getOAuthProviderApi(ctx,options).hashToken(raw.slice(MCP_REFRESH_TOKEN_PREFIX.length),'refresh_token');
            const token = await ctx.context.adapter.findOne<{userId:string|null}>({model:'oauthRefreshToken',where:[{field:'token',value:stored}]});
            if (!token?.userId) return;
            const user = await ctx.context.internalAdapter.findUserById(token.userId) as {disabled?:boolean;isSystem?:boolean}|null;
            if (!user || user.disabled || user.isSystem) throw new APIError('BAD_REQUEST',{error:'invalid_grant',error_description:'Invalid refresh token.'});
          }),
        },
        {
          // A Sotai MCP connection is long-lived ("Connected apps", revoked by the user), so it
          // always gets a refresh token. The protected-resource metadata does not advertise
          // offline_access (it is an authorization-server scope), so MCP clients that request the
          // advertised scopes would otherwise lose access after an hour.
          matcher: (ctx) => ctx.path === '/oauth2/authorize',
          handler: createAuthMiddleware(async (ctx) => {
            const scope = typeof ctx.query?.scope === 'string' ? ctx.query.scope : '';
            const scopes = scope.split(' ').filter(Boolean);
            if (scopes.length === 0 || scopes.includes('offline_access')) return;
            return { context: { query: { ...ctx.query, scope: [...scopes, 'offline_access'].join(' ') } } };
          }),
        },
      ],
    },
    endpoints: {
      sotaiVerifyMcpAccessToken: createAuthEndpoint(
        '/sotai/mcp/verify-access-token',
        { method: 'POST', body: z.object({ token: z.string() }), metadata: { SERVER_ONLY: true } },
        async (ctx): Promise<McpTokenGrant | null> => {
          const raw = ctx.body.token;
          if (!raw.startsWith(MCP_ACCESS_TOKEN_PREFIX)) return null;
          const stored = await getOAuthProviderApi(ctx, options).hashToken(raw.slice(MCP_ACCESS_TOKEN_PREFIX.length), 'access_token');
          const token = await ctx.context.adapter.findOne<StoredAccessToken>({ model: 'oauthAccessToken', where: [{ field: 'token', value: stored }] });
          if (!token || token.revoked || !token.userId || !token.clientId) return null;
          if (!token.expiresAt || new Date(token.expiresAt).getTime() <= Date.now()) return null;
          // Audience binding (RFC 8707): only a token minted for /mcp works on /mcp.
          if (!(token.resources ?? []).includes(options.resource)) return null;
          // Sender-constrained (DPoP) tokens would need the proof checked here; Sotai accepts bearer tokens only.
          if (token.confirmation) return null;
          const client = await ctx.context.adapter.findOne<StoredClient>({ model: 'oauthClient', where: [{ field: 'clientId', value: token.clientId }] });
          if (!client || client.disabled) return null;
          // The connection must still exist: revoking it in "Connected apps" deletes the consent.
          const consent = await ctx.context.adapter.findOne<StoredConsent>({
            model: 'oauthConsent',
            where: [
              { field: 'userId', value: token.userId },
              { field: 'clientId', value: token.clientId },
            ],
          });
          if (!consent) return null;
          return { accessTokenId: token.id, userId: token.userId, clientId: token.clientId, connectionId: consent.id, scopes: token.scopes ?? [] };
        },
      ),
      sotaiListMcpConnections: createAuthEndpoint(
        '/sotai/mcp/list-connections',
        { method: 'POST', body: z.object({ userId: z.string() }), metadata: { SERVER_ONLY: true } },
        async (ctx): Promise<McpConnectionRow[]> => {
          const consents = await ctx.context.adapter.findMany<StoredConsent>({ model: 'oauthConsent', where: [{ field: 'userId', value: ctx.body.userId }] });
          const rows: McpConnectionRow[] = [];
          for (const consent of consents) {
            const client = await ctx.context.adapter.findOne<StoredClient>({ model: 'oauthClient', where: [{ field: 'clientId', value: consent.clientId }] });
            rows.push({
              id: consent.id,
              clientId: consent.clientId,
              clientName: client?.name ?? null,
              redirectUris: client?.redirectUris ?? [],
              scopes: consent.scopes ?? [],
              createdAt: consent.createdAt,
              updatedAt: consent.updatedAt,
            });
          }
          return rows;
        },
      ),
      sotaiRevokeMcpConnection: createAuthEndpoint(
        '/sotai/mcp/revoke-connection',
        { method: 'POST', body: z.object({ userId: z.string(), consentId: z.string() }), metadata: { SERVER_ONLY: true } },
        async (ctx): Promise<{ revoked: boolean }> => {
          const { userId, consentId } = ctx.body;
          const consent = await ctx.context.adapter.findOne<StoredConsent>({ model: 'oauthConsent', where: [{ field: 'id', value: consentId }] });
          if (!consent || consent.userId !== userId) return { revoked: false };
          const agent = await authorization.id('agent', `oauth:${consent.id}`);
          if (agent !== authorization.UNKNOWN) await authorization.apply({ $: 'Person', id: await authorization.id('user', userId) }, { $: 'RevokeAgent', id: agent });
          const where = [
            { field: 'userId', value: userId },
            { field: 'clientId', value: consent.clientId },
          ];
          await ctx.context.adapter.deleteMany({ model: 'oauthAccessToken', where });
          await ctx.context.adapter.deleteMany({ model: 'oauthRefreshToken', where });
          await ctx.context.adapter.delete({ model: 'oauthConsent', where: [{ field: 'id', value: consentId }] });
          return { revoked: true };
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}

function buildAuth(pool: Pool, config: AuthConfig) {
  const db = new Kysely<unknown>({
    dialect: new PostgresDialect({ pool: new Proxy(pool, { get(target, key) {
      if (key === 'connect') return async () => {
        const client = activeTransactionClient();
        return client ? new Proxy(client, { get(c, k) { return k === 'release' ? () => {} : typeof c[k as keyof typeof c] === 'function' ? (c[k as keyof typeof c] as Function).bind(c) : c[k as keyof typeof c]; } }) : target.connect();
      };
      const value = target[key as keyof Pool]; return typeof value === 'function' ? value.bind(target) : value;
    } }) }),
    plugins: [new CamelCasePlugin({ maintainNestedObjectKeys: true })],
  });
  const oauth = mcpOptions(config);
  return betterAuth({
    appName: productName(),
    baseURL: config.publicOrigin,
    basePath: '/api/auth',
    secret: config.secret,
    trustedOrigins: [config.publicOrigin],
    database: (options: BetterAuthOptions) => personalDataAdapter(kyselyAdapter(db, { type: 'postgres', transaction: false })(options)),
    telemetry: { enabled: false },
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 256, autoSignIn: true },
    user: {
      modelName: 'users',
      additionalFields: {
        isAdmin: { type: 'boolean', required: false, defaultValue: false, input: false },
        disabled: { type: 'boolean', required: false, defaultValue: false, input: false },
        lang: { type: 'string', required: false, input: false },
        username: { type: 'string', required: false, input: false },
        isSystem: { type: 'boolean', required: false, defaultValue: false, input: false },
      },
      validateUserInfo: async ({ user, source }) => {
        if (source.method === 'email-password' && source.action === 'create-user') {
          return admitPasswordSignup(String(user.email ?? ''));
        }
        if (source.method === 'oauth' && source.oauth?.providerId === ENTRA_PROVIDER_ID) {
          const profile = source.oauth.profile ?? {};
          if (source.action === 'link-account') return admitMicrosoftLink(String(user.id ?? ''), String(user.email ?? ''), profile);
          return admitEntraIdentity(profile);
        }
        // No other way to create a user or link an identity exists in Sotai.
        if (source.action !== 'sign-in') return { error: 'signup_not_allowed', errorDescription: 'Accounts are created by invitation only.' };
        return undefined;
      },
    },
    session: {
      modelName: 'sessions',
      expiresIn: config.sessionTtlSeconds,
      // A fixed lifetime from sign-in, the same rule as before Better Auth.
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    account: {
      modelName: 'accounts',
      accountLinking: {
        enabled: true,
        // A sign-in with Microsoft for the email of an existing account fails with `account_not_linked`.
        disableImplicitLinking: true,
        // Entra's email claim is not verified (microsoftSignIn.ts). An explicit link still needs the user's own
        // session and the same email, so Better Auth may treat the provider as trusted for it.
        trustedProviders: [ENTRA_PROVIDER_ID],
        allowDifferentEmails: false,
      },
      encryptOAuthTokens: true,
    },
    verification: { modelName: 'verifications' },
    rateLimit: {
      // Password sign-in and sign-up use Sotai's own limiter (loginLimit.ts) in the HTTP mount.
      customRules: { '/sign-in/email': false, '/sign-up/email': false },
    },
    disabledPaths: [
      // Sotai's routes own these: tokens through /api/me/tokens, profile through /api/me/preferences.
      '/api-key/create',
      '/api-key/get',
      '/api-key/list',
      '/api-key/update',
      '/api-key/delete',
      '/api-key/delete-all-expired-api-keys',
      '/update-user',
      '/change-email',
      '/delete-user',
      '/unlink-account',
    ],
    advanced: {
      cookiePrefix: 'sotai',
      useSecureCookies: config.secureCookies,
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            // Whatever the request carried, only the sign-up gate decides admin rights.
            const grant = currentSignupState()?.grant;
            const isAdmin = grant?.via === 'bootstrap';
            const id = await admit(user);
            return { data: { ...user, id, isAdmin, disabled: false, isSystem: false } };
          },
        },
      },
      session: {
        create: {
          before: async (session, ctx) => {
            const context = ctx?.context ?? (await getAuth().$context);
            const user = await context.internalAdapter.findUserById(session.userId);
            const flags = user as (typeof user & { disabled?: boolean; isSystem?: boolean }) | null;
            if (flags?.isSystem) throw new APIError('FORBIDDEN', { message: 'A system account cannot sign in.', code: 'SYSTEM_ACCOUNT' });
            if (!flags || flags.disabled) throw new APIError('FORBIDDEN', { message: 'This account is disabled.', code: 'ACCOUNT_DISABLED' });
          },
        },
        delete: {
          after: async (session) => {
            closeSessionConnections(session.token);
          },
        },
      },
    },
    plugins: [
      apiKey({
        defaultPrefix: PAT_PREFIX,
        enableMetadata: true,
        requireName: true,
        maximumNameLength: 80,
        enableSessionForAPIKeys: false,
        rateLimit: { enabled: false },
        schema: { apikey: { modelName: 'apiKeys' } },
      }),
      ...entraPlugin(config),
      mcp(oauth),
      cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
      sotaiMcpPlugin(oauth),
    ],
  });
}

export type SotaiAuth = ReturnType<typeof buildAuth>;

let instance: { auth: SotaiAuth; pool: Pool } | null = null;

/**
 * The process-wide instance, built on first use. It is rebuilt when the pool
 * changes (a test file closes the pool and opens one on its own schema).
 */
export function getAuth(): SotaiAuth {
  const pool = getPool();
  if (!instance || instance.pool !== pool) instance = { auth: buildAuth(pool, authConfig()), pool };
  return instance.auth;
}
