// Alignment adapter: these are public API assumptions, not a second implementation.
// Keep route names, wire fields, consent parsing, and configurable lifetimes here.
// Email/password endpoints follow Better Auth; Sotai admin/PAT/invite routes retain
// their existing public shapes. No old-auth fallback is permitted.
export const base = 'http://127.0.0.1:4880';

// Align if the authorization server publishes its issuer under /api/auth.
export const authorizationIssuer = `${base}/api/auth`;

export const issuer = 'http://127.0.0.1:8088';

export const control = 'http://127.0.0.1:4881';

export const bootstrapEmail = 'bootstrap@example.com';

export const password = 'Gate-local-password-927!';

export const tenant = 'gate-tenant';

export const otherTenant = 'other-tenant';

export const routes = {
  signup: '/api/auth/sign-up/email', login: '/api/auth/sign-in/email',
  logout: '/api/auth/sign-out', session: '/api/auth/get-session',
  sso: '/api/auth/sign-in/social', users: '/api/users',
  invites: '/api/invites', inspectInvite: (token: string) => `/api/invite/${token}`,
  acceptInvite: (token: string) => `/api/invite/${token}/accept`,
  tokens: '/api/me/tokens', account: '/api/me/preferences',
  protected: ['/api/spaces', '/api/me/stars', '/api/notifications'],
  spaces: '/api/spaces', pages: '/api/pages',
  grant: (node: string, user: string) => `/api/nodes/${node}/grants/user/${user}`,
  connections: '/api/me/oauth-connections', consent: '/api/auth/oauth2/consent',
  mcp: '/mcp', events: '/events', collab: (id: string) => `/collab/${id}`,
  removed: ['/api/auth/setup', '/api/auth/google/start', '/api/auth/google/callback',
    '/api/auth/github-connect/start', '/api/auth/github-connect/callback'],
};

// Server configuration contract for the local fixture. The implementer must align
// these names if its production configuration differs. The session lifetime is a
// normal operator setting, never a database update or a test-only bypass.
export function serverEnvironment(bootstrap = true, https = false, shortSession = false) {
  return {
    PORT: '4880', PUBLIC_URL: `${https ? 'https' : 'http'}://127.0.0.1:4880`,
    ...(bootstrap ? { SOTAI_BOOTSTRAP_ADMIN_EMAIL: bootstrapEmail } : {}),
    ENTRA_TENANT_ID: tenant, ENTRA_CLIENT_ID: 'gate-client',
    ENTRA_CLIENT_SECRET: 'local-fixture-client-secret', ENTRA_ISSUER: issuer,
    SOTAI_SESSION_TTL_SECONDS: shortSession ? '2' : '3600',
  };
}

// Sotai response shapes: /api/users -> {users:[{id,email,name,isAdmin,disabled}]};
// /api/invites -> {invites:[...]}; create -> {id,url,expiresAt};
// /api/me/tokens -> {tokens:[{id,name,scopes}]}; create -> {id,token};
// /api/me/oauth-connections -> {connections:[{id}]}; spaces/pages -> {slug}/{id}.
// User PATCH uses {disabled,isAdmin}; profile PATCH uses {name}.
// Invitation acceptance uses {email,password,name}; signup uses the same fields.
// Invitation creation accepts an absolute expiresAt timestamp for a short-lived
// invite; it must return that timestamp unchanged. Session responses expose only
// the effective group names and explicit grants through the following fields.
export const fields = {
  sessionGroups: 'groups', sessionGrants: 'grants', inviteExpiry: 'expiresAt', inviteValid: 'valid',
};

export const ssoBody = () => ({ provider: 'entra', callbackURL: `${base}/`, errorCallbackURL: `${base}/?ssoError=1` });

export const consent = {
  // Better Auth OAuth-provider 1.7: for a JSON request, authorize answers {redirect,url}; the
  // url is the consent page with the signed authorization query. POST /api/auth/oauth2/consent
  // takes {accept, oauth_query}; without `scope` it accepts every requested scope.
  codeField: 'url',
  body: (code: string) => ({ accept: true, oauth_query: new URL(code, base).search.slice(1) }),
  // Consent approval answers Location, or JSON {redirect_uri} or {url}.
  redirect: (r: { headers: Headers; body: any }) => r.headers.get('location') ?? r.body?.redirect_uri ?? r.body?.url,
};

export const limits = { loginAttempts: 30, sessionWaitMs: 3000, socketCloseMs: 3500 };
