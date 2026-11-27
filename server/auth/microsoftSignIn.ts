import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { decodeJwt } from 'jose';
import { ENTRA_PROVIDER_ID, type AuthConfig } from './config.js';
import { currentSignupState } from './signupState.js';

export function entraPlugin(config: AuthConfig) {
  const entra = config.entra;

  if (!entra) return [];

  return [
    genericOAuth({
      config: [
        {
          providerId: ENTRA_PROVIDER_ID,
          name: 'Microsoft',
          discoveryUrl: entra.discoveryUrl,
          clientId: entra.clientId,
          clientSecret: entra.clientSecret,
          scopes: ['openid', 'profile', 'email'],
          pkce: true,
          // The ID token is checked against the discovery JWKS (signature), the issuer,
          // the audience, its expiry and the nonce sent with the authorization request.
          requireIdTokenVerification: true,
          // The account key is the Entra object id (`oid`), the id that SCIM sends as
          // externalId (INTENT rule 98). Better Auth keys accounts by this resolver, not by
          // the `id` that getUserInfo returns; without it, it would use the pairwise `sub`.
          // A token without `oid` (an OIDC provider that is not Entra) keeps `sub`.
          accountSubject: ({ profile }) => (typeof profile.oid === 'string' && profile.oid ? profile.oid : String(profile.sub ?? '')),
          // Called only after that check passed. The profile is the ID token's claims,
          // `tid` included, so the tenant allowlist in signupPolicy.ts can read it.
          getUserInfo: async (tokens) => {
            if (!tokens.idToken) return null;
            const claims = decodeJwt(tokens.idToken);
            const subject = typeof claims.oid === 'string' && claims.oid ? claims.oid : typeof claims.sub === 'string' ? claims.sub : undefined;
            const email = typeof claims.email === 'string' && claims.email ? claims.email : typeof claims.preferred_username === 'string' ? claims.preferred_username : undefined;

            if (!subject || !email) return null;
            const tenant = typeof claims.tid === 'string' ? claims.tid.toLowerCase() : '';
            const state = currentSignupState();

            if (state && typeof claims.oid === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claims.oid) && entra.tenantIds.includes(tenant)) {
              state.microsoft = { objectId: claims.oid.toLowerCase(), tenant };
            }

            return {
              ...claims,
              id: subject,
              email: email.toLowerCase(),
              name: typeof claims.name === 'string' && claims.name ? claims.name : email,
              emailVerified: false,
            };
          },
        },
      ],
    }),
    linkGuard(),
  ];
}

/**
 * `/link-social` takes the redirect flow to Entra only. Its other provider ids and its `idToken` form (a token the
 * browser presents, which links without `validateUserInfo`, so without the tenant and user checks) are refused before
 * Better Auth reads them.
 */
function linkGuard() {
  return {
    id: 'sotai-link-guard',
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === '/link-social',
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as Record<string, unknown> | undefined;

            if (body?.provider !== ENTRA_PROVIDER_ID || body.idToken !== undefined) {
              throw new APIError('BAD_REQUEST', { message: 'Only a Microsoft account can be linked, through Microsoft sign-in.', code: 'LINK_NOT_ALLOWED' });
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
