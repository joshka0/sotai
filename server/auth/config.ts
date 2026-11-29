/**
 * Sign-in configuration, read once from the environment. Every value that a
 * deployment must set fails loudly here with the name of the variable, instead
 * of a default that would work by accident.
 *
 *   PUBLIC_URL                   the origin users open. It is the Better Auth base URL,
 *                                the only trusted origin for cookie requests, and the
 *                                issuer of MCP OAuth tokens. Required in production.
 *   FOLIO_SECRET                 the instance secret (at least 32 characters). Besides
 *                                encrypting saved credentials (secretCrypto.ts), it signs
 *                                session cookies and encrypts sign-in state. Required.
 *   FOLIO_BOOTSTRAP_ADMIN_EMAIL  one address that may sign up once without an
 *                                invitation and becomes an instance admin. Optional.
 *   FOLIO_SESSION_TTL_SECONDS    session lifetime (default 30 days).
 *   ENTRA_TENANT_ID              comma-separated allowlist of Entra tenant ids. With
 *   ENTRA_CLIENT_ID              the client id and secret, it switches on "Sign in with
 *   ENTRA_CLIENT_SECRET          Microsoft". All three or none.
 *   ENTRA_ISSUER                 the OIDC issuer (default: the v2.0 issuer of the first
 *                                tenant). Its discovery document is
 *                                <issuer>/.well-known/openid-configuration. The Graph sync
 *                                also asks the issuer's origin for its token.
 *   ENTRA_GRAPH_URL              the Microsoft Graph base URL for the directory sync
 *                                (default https://graph.microsoft.com/v1.0).
 *   ENTRA_SYNC_INTERVAL_MINUTES  minutes between scheduled directory syncs (default 15);
 *                                0 turns the schedule off. "Sync now" still works.
 *   ENTRA_API_AUDIENCE           Sotai's application id URI, accepted as the audience of
 *                                delegated access tokens beside ENTRA_CLIENT_ID. Optional.
 *   ENTRA_DELEGATED_CLIENT_IDS   comma-separated client ids of apps that may call /mcp on
 *                                behalf of a person with an Entra access token
 *                                (docs/design/entra-delegated-tokens.md). Empty turns it off.
 */
import { SERVER_PORT } from '../../shared/ports.js';
import { loadEnv } from '../env.js';
import { normalizePublicUrl } from '../publicUrl.js';

export const ENTRA_PROVIDER_ID = 'entra';

const DEFAULT_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

const DEFAULT_SYNC_INTERVAL_MINUTES = 15;

export interface EntraConfig {
  /** Lower-case tenant ids; the `tid` claim of an ID token must be one of them. */
  tenantIds: string[];
  clientId: string;
  clientSecret: string;
  issuer: string;
  /** ENTRA_API_AUDIENCE, or null: delegated tokens must then name ENTRA_CLIENT_ID. */
  apiAudience: string | null;
  /** Lower-case client ids allowed to send delegated tokens; empty turns them off. */
  delegatedClientIds: string[];
  discoveryUrl: string;
  /** Microsoft Graph base URL, no trailing slash. */
  graphUrl: string;
  /** Origin that issues the client-credentials token: the issuer's origin. */
  authority: string;
  /** 0: no scheduled sync. */
  syncIntervalMinutes: number;
}

export interface AuthConfig {
  /** Scheme + host (+ port), no trailing slash. */
  publicOrigin: string;
  secret: string;
  /** True when PUBLIC_URL is https: cookies carry `Secure`. */
  secureCookies: boolean;
  bootstrapAdminEmail: string | null;
  sessionTtlSeconds: number;
  entra: EntraConfig | null;
  /** The MCP protected resource: <publicOrigin>/mcp. */
  mcpResource: string;
}

function required(name: string, hint: string): string {
  const value = process.env[name]?.trim();

  if (!value) throw new Error(`${name} is not set. ${hint}`);

  return value;
}

const MIN_SECRET_LENGTH = 32;

function instanceSecret(): string {
  const secret = required('FOLIO_SECRET', 'Generate one with `openssl rand -hex 32` and keep it stable: changing it signs everybody out and makes saved credentials unreadable.');

  if (secret.length < MIN_SECRET_LENGTH) throw new Error(`FOLIO_SECRET must be at least ${MIN_SECRET_LENGTH} characters long.`);

  return secret;
}

function publicOrigin(): string {
  const raw = process.env.PUBLIC_URL?.trim();

  if (raw) {
    const url = new URL(normalizePublicUrl(raw));

    return url.origin;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('PUBLIC_URL is not set. Set it to the address users open (for example https://sotai.example.com).');
  }

  // Development and tests only: the server's own loopback address.
  const port = process.env.PORT ? Number(process.env.PORT) : SERVER_PORT;

  return `http://localhost:${port}`;
}

function sessionTtlSeconds(): number {
  const raw = process.env.FOLIO_SESSION_TTL_SECONDS?.trim();

  if (!raw) return DEFAULT_SESSION_TTL_SECONDS;
  const n = Number(raw);

  if (!Number.isInteger(n) || n < 1) throw new Error(`FOLIO_SESSION_TTL_SECONDS must be a positive whole number of seconds, got "${raw}".`);

  return n;
}

function entraConfig(): EntraConfig | null {
  const tenant = process.env.ENTRA_TENANT_ID?.trim();
  const clientId = process.env.ENTRA_CLIENT_ID?.trim();
  const clientSecret = process.env.ENTRA_CLIENT_SECRET?.trim();
  const set = [tenant, clientId, clientSecret].filter(Boolean).length;

  if (set === 0) return null;

  if (set !== 3) throw new Error('Entra sign-in needs ENTRA_TENANT_ID, ENTRA_CLIENT_ID and ENTRA_CLIENT_SECRET together. Set all three, or none.');

  const tenantIds = tenant!
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  if (tenantIds.length === 0) throw new Error('ENTRA_TENANT_ID must name at least one tenant id.');
  const issuer = (process.env.ENTRA_ISSUER?.trim() || `https://login.microsoftonline.com/${tenantIds[0]}/v2.0`).replace(/\/$/, '');
  const graphUrl = (process.env.ENTRA_GRAPH_URL?.trim() || 'https://graph.microsoft.com/v1.0').replace(/\/$/, '');

  return {
    tenantIds, clientId: clientId!, clientSecret: clientSecret!, issuer, discoveryUrl: `${issuer}/.well-known/openid-configuration`,
    apiAudience: process.env.ENTRA_API_AUDIENCE?.trim() || null,
    delegatedClientIds: (process.env.ENTRA_DELEGATED_CLIENT_IDS ?? '').split(',').map((id) => id.trim().toLowerCase()).filter(Boolean),
    graphUrl, authority: new URL(issuer).origin, syncIntervalMinutes: syncIntervalMinutes(),
  };
}

function syncIntervalMinutes(): number {
  const raw = process.env.ENTRA_SYNC_INTERVAL_MINUTES?.trim();

  if (!raw) return DEFAULT_SYNC_INTERVAL_MINUTES;
  const n = Number(raw);

  if (!Number.isFinite(n) || n < 0) throw new Error(`ENTRA_SYNC_INTERVAL_MINUTES must be a number of minutes, 0 or more (0 turns the schedule off), got "${raw}".`);

  return n;
}

let cached: AuthConfig | null = null;

export function authConfig(): AuthConfig {
  if (cached) return cached;
  loadEnv();
  const origin = publicOrigin();
  const bootstrap = process.env.FOLIO_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() || null;
  cached = {
    publicOrigin: origin,
    secret: instanceSecret(),
    secureCookies: origin.startsWith('https://'),
    bootstrapAdminEmail: bootstrap,
    sessionTtlSeconds: sessionTtlSeconds(),
    entra: entraConfig(),
    mcpResource: `${origin}/mcp`,
  };

  return cached;
}

/** Tests change the environment between files; the next authConfig() call reads it again. */
export function __resetAuthConfigForTests(): void {
  cached = null;
}
