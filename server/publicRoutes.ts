/**
 * The routes that need no session: health, the sign-in state and Better Auth,
 * and every capability-link route (share, invitation, export,
 * public sites, assets, files). index.ts registers them on the root scope, so
 * the protected scope's requireIdentity hook never runs for them.
 */
import type { FastifyInstance } from 'fastify';
import { registerPublicAssistantRoutes } from './assistant/publicRoutes.js';
import { registerAssetRoute } from './assetRoute.js';
import { registerAuthHttp } from './auth/http.js';
import { registerPublicAuthRoutes } from './auth/routes.js';
import { registerPublicExportRoutes } from './export/routes.js';
import { registerFileRoutes } from './fileAccess.js';
import { registerPublicInviteRoutes } from './inviteRoutes.js';
import { registerPublicShareRoutes } from './shareRoutes.js';
import { registerPublicSeoRoutes } from './publicSeo.js';
import { registerPublicSiteRoutes } from './publicSiteRoutes.js';

export async function registerPublicRoutes(app: FastifyInstance): Promise<void> {
  // Health, the auth state, and Better Auth.
  app.get('/api/health', async () => ({ ok: true }));
  registerPublicAuthRoutes(app);
  // Better Auth at /api/auth/* (sign-in, sign-up, sign-out, Entra SSO, the OAuth
  // authorization server for /mcp) and the OAuth discovery documents.
  await registerAuthHttp(app);
  // GET /api/share/:token — no session
  // at all, same public scope as the auth routes above.
  registerPublicShareRoutes(app);
  // Round 9: GET /api/invite/:token, POST /api/invite/:token/accept — same.
  registerPublicInviteRoutes(app);
  // Round 23: GET /share/:token.md — raw markdown for an AI agent/script, same
  // public trust boundary as the share routes above (token IS the auth).
  registerPublicExportRoutes(app);
  // Public sites (13.10.2026): GET /api/public/** — anonymous, read-only views of
  // a space whose visibility is 'public'. Never touches request.authUser.
  registerPublicSiteRoutes(app);
  // "Ask Sotai AI" on a public site: POST/GET /api/public/spaces/:slug/assistant/** —
  // anonymous, Ask-only, confined to that one space, limited per IP and per space.
  registerPublicAssistantRoutes(app);
  // Public sites, SEO (14.10.2026): GET /robots.txt, /sitemap.xml (both by Host) and
  // /public/:slug/sitemap.xml. Real routes, so they win over the SPA fallback.
  registerPublicSeoRoutes(app);

  // Round 8 follow-up (prod bug: images inside a shared page were 401ing for a
  // guest — this route used to live inside the session-gated scope below).
  // GET /a/:sha/:filename is keyed purely by a 64-hex SHA-256 content hash
  // (assets.getAsset itself rejects anything not matching that shape) with NO
  // space/page association stored anywhere — the hash IS the access control,
  // exactly the same "unguessable capability URL" trust model the share token
  // uses. A shared page's rendered <img>/<a> tags point straight at this URL
  // regardless of who's viewing it, so it has to work with no session.
  // TRADEOFF, explicit: anyone who obtains the exact /a/<sha>/<filename> URL
  // (page source, browser network tab, a forwarded link) can fetch that asset
  // indefinitely — with no session and, unlike a share link, no revocation
  // path short of deleting the asset row itself. Accepted for the same reason
  // an inline image in an emailed PDF or a shared Google Doc is: the asset
  // was already handed to the page's recipient by design; this only removes
  // the redundant SEPARATE credential check for fetching what the page
  // already links to.
  // The response type/disposition/CSP come from the bytes (server/safeServe.ts),
  // never from the MIME type the uploader claimed — see assetRoute.ts.
  registerAssetRoute(app);

  // Round 8 follow-up: /files/<space>/<path> accepts a share token (?share=)
  // as an alternative to a session. Its own scope — deliberately NOT inside
  // protectedScope below — because that scope's blanket requireIdentity hook
  // runs first and would 401 a guest before this route ever got a chance to
  // check the token; onRequest hooks apply by registration scope, not route
  // order, so the only way to let a guest in here is to never put this route
  // under that blanket hook in the first place.
  // Who may read which file — page access for a session, the share's own
  // page set for a guest, no dotfiles/.git ever — is server/fileAccess.ts.
  await app.register(registerFileRoutes);
}
