// Must stay the first import: error reporting is initialised before the modules it instruments (server/instrument.ts).
import './instrument.js';
import { registerWriteCredentialContext } from './auth/writeCredential.js';
import { interruptImportJobs } from './importJobs.js';
import { startTransferCleanup } from './assetTransfer/cleanup.js';
import { registerActivityRoutes } from './activity/routes.js';
import { AuditRetention } from './activity/retention.js';
import { activeTheme, productName } from './theme/index.js';
import { registerThemeRoutes } from './theme/routes.js';
import { startOcrWorker } from './ocr/worker.js';
import Fastify from 'fastify';
// These @fastify/* plugins are CJS (`export =`); this project has no
// esModuleInterop, so import the namespace and pull out `.default` (typed as
// a plain callable plugin, unlike the namespace binding itself).
import * as fastifyCorsModule from '@fastify/cors';
import * as fastifyMultipartModule from '@fastify/multipart';
import * as fastifyStaticModule from '@fastify/static';
import path from 'node:path';
import fs from 'node:fs';
import * as fastifyCookieModule from '@fastify/cookie';
import { SERVER_PORT } from '../shared/ports.js';
import { loadEnv } from './env.js';
import { HttpError } from './errors.js';
import * as storage from './storage.js';
import * as collab from './collab.js';
import { registerRoutes } from './routes.js';
import { registerPublicRoutes } from './publicRoutes.js';
import { registerTableRoutes } from './tables/routes.js';
import { registerFormRoutes } from './forms/routes.js';
import { registerExportRoutes } from './export/routes.js';
import { registerAuthorizationRoutes } from './authorization/routes.js';
import { current as loadAuthorization, AuthorizationError } from './authorization/store.js';
import { registerPublicSiteAdminRoutes } from './publicSiteRoutes.js';
import { publicSiteForShell } from './publicSites.js';
import { resolvePublicSiteHead } from './publicSiteMeta.js';
import { registerSpaceAppearanceRoutes } from './spaceAppearanceRoutes.js';
import { registerPageTimerRoutes } from './pageTimerRoutes.js';
import { registerPropertiesRoutes } from './propertiesRoutes.js';
import { registerBaseRoutes } from './bases/routes.js';
import { registerSpaceFilesRoutes } from './spaceFilesRoutes.js';
import { registerTrashRoutes } from './trash/routes.js';
import { registerPageChangeRoutes } from './pageChangesRoutes.js';
import { registerCommentRoutes } from './comments/routes.js';
import { registerTagRoutes } from './tagsRoutes.js';
import { registerSavedSearchRoutes } from './savedSearchesRoutes.js';
import { registerMarkdownImportRoutes } from './markdownImport/routes.js';
import { registerAssistantRoutes } from './assistant/routes.js';
import { registerAssistantAdminRoutes } from './assistant/adminRoutes.js';
import { registerNotificationRoutes } from './notifications/routes.js';
import * as notificationSocket from './notifications/socket.js';
import { startTreeSignal } from './treeSignal.js';
import * as assistantRuns from './assistant/runs.js';
import { registerMcpRoutes } from './mcpRoutes.js';
import { requireIdentity } from './auth/identity.js';
import { bindSaveActor } from './tasks/saveActor.js';
import { authConfig } from './auth/config.js';
import { getAuth } from './auth/betterAuth.js';
import { registerProtectedAuthRoutes } from './auth/routes.js';
import { requestLogSerializers } from './logRedaction.js';
import { ensurePgReachable, getPool, query } from './db/pool.js';
import { runMigrations } from '../db/migrate.js';
import { rekeyEntraAccounts } from './auth/entraAccountKey.js';
import { backfillPinnedAdmissions } from './auth/emailProofs.js';
import { refreshEmailProofsAtStartup } from './auth/graphEmailProofs.js';
import { registerEntraSyncRoutes } from './entraSync/routes.js';
import { registerIntegrationHealthRoutes } from './integrationHealth/routes.js';
import { registerInstanceLanguageRoutes } from './instanceLanguageRoutes.js';
import { startEntraSync } from './entraSync/schedule.js';
import { getRedis } from './db/redis.js';
import { shouldServeSpaFallback, spaStaticOptions } from './spaFallback.js';
import { matchShareRoute, renderShareIndexHtml } from './shareMeta.js';
import { renderIndexHtml } from './pageMeta.js';
import { publicUrlOrOrigin } from './publicUrl.js';
import { demoMaxUploadBytes, isDemoMode } from './demo.js';
import { parseTrustProxy } from './trustProxy.js';
import { flushSentry } from './sentry.js';
import { flushTelemetry, logTraceFields } from './telemetry.js';
import { startSweeper } from './indexV2/sweeper.js';
import { taskReminderConfig } from './taskReminders/config.js';
import { startTaskReminders } from './taskReminders/schedule.js';
import { shutdown, trackAdmittedRequests, type BackgroundWork } from './shutdown.js';
import { registerShareLinkListRoutes } from './shareLinkListRoutes.js';
import { registerArtifactSecurity, registerHtmlArtifactRoutes } from './htmlArtifacts.js';

loadEnv();

const fastifyCors = fastifyCorsModule.default;

const fastifyMultipart = fastifyMultipartModule.default;

const fastifyStatic = fastifyStaticModule.default;

const fastifyCookie = fastifyCookieModule.default;

// `PORT` overrides the shared SERVER_PORT contract for THIS process only — used to run a
// second, disposable instance for smoke-testing while another one (e.g. `npm run dev`) is
// already bound to the default port. The contract itself (and the web dev proxy) is untouched.
const PORT = process.env.PORT ? Number(process.env.PORT) : SERVER_PORT;

// TRUST_PROXY (server/trustProxy.ts): off unless the operator says how many
// reverse proxies sit in front, so a client can't forge X-Forwarded-For.
const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);

// Same as `logger: true`, except OAuth callback query strings (one-time codes) are redacted — see logRedaction.ts.
const app = Fastify({ logger: { level: 'info', serializers: requestLogSerializers, mixin: logTraceFields }, trustProxy });

// Shutdown lets the admitted requests finish (shutdown.ts).
trackAdmittedRequests(app);

registerWriteCredentialContext(app);

app.decorateRequest('authUser', null);

app.decorateRequest('identity', null);

app.setErrorHandler((err, request, reply) => {
  if (err instanceof AuthorizationError) {
    reply.status(err.status).send({ error: err.message, reason: err.reason });

    return;
  }

  if (err instanceof HttpError) {
    reply.status(err.status).send({ error: err.message, ...(err.code ? { code: err.code } : {}), ...(err.reason ? { reason: err.reason } : {}) });

    return;
  }

  const message = err instanceof Error ? err.message : 'invalid request';

  // fastify's own body/schema validation errors carry a `validation` array.
  if ((err as { validation?: unknown }).validation) {
    reply.status(400).send({ error: message });

    return;
  }

  // Fastify's own built-in errors (malformed JSON body, unsupported media type,
  // payload too large, etc. — e.g. FST_ERR_CTP_INVALID_JSON_BODY) already carry
  // the right client-error status on `statusCode`; respect it instead of
  // reporting every non-HttpError as a misleading 500.
  const fastifyStatus = (err as { statusCode?: number }).statusCode;

  if (fastifyStatus && fastifyStatus >= 400 && fastifyStatus < 500) {
    reply.status(fastifyStatus).send({ error: message });

    return;
  }

  request.log.error(err);
  reply.status(500).send({ error: 'internal server error' });
});

let spaFallbackRoot: string | null = null;

app.setNotFoundHandler(async (request, reply) => {
  if (!spaFallbackRoot || !shouldServeSpaFallback(request.raw.method, request.url)) {
    reply.status(404).send({ error: 'not found' });

    return;
  }

  const indexPath = path.join(spaFallbackRoot, 'index.html');
  // Every index.html response carries the link-preview meta (pageMeta.ts), a
  // cheap string rewrite. /share/:token(/p/:pageId) is the ONE route that also
  // needs a DB lookup (shareMeta.ts); matchShareRoute is a single regex test,
  // so a non-share route never pays for it.
  const pathname = request.url.split('?')[0];
  const requestOrigin = `${request.protocol}://${request.hostname}`;
  // A published space (public sites): its own host, or /public/<slug>, gets the
  // page's SEO head (publicSiteMeta.ts: title, description, canonical, lang,
  // favicon, noindex) and, on its own host, the sotai-public-site marker. A page
  // that is not on the site answers 404 with the same shell (the SPA still
  // renders its not-found view; a crawler sees the status).
  const head = await resolvePublicSiteHead(request.hostname, pathname, requestOrigin);
  const site = head ? head.site : await publicSiteForShell(request.hostname, pathname);
  const indexHtml = renderIndexHtml(fs.readFileSync(indexPath, 'utf8'), requestOrigin, pathname, site);
  const shareMatch = matchShareRoute(pathname);

  if (!shareMatch) {
    reply.status(head?.status ?? 200).type('text/html').send(indexHtml);

    return;
  }

  // Share links are unlisted, not public — same header the JSON share
  // endpoint sets (routes.ts's registerPublicShareRoutes), now also on the
  // HTML a preview bot/crawler actually fetches for these routes.
  reply.header('X-Robots-Tag', 'noindex');
  const origin = publicUrlOrOrigin(requestOrigin);
  const html = await renderShareIndexHtml(indexHtml, pathname, `${origin}${request.url}`);
  reply.type('text/html').send(html);
});

async function main(): Promise<void> {
  // Sign-in configuration first: a missing FOLIO_SECRET or PUBLIC_URL stops the start with the variable's name.
  activeTheme();
  registerArtifactSecurity(app, authConfig().publicOrigin);
  // Task due reminders (ADR 0031): an unknown time zone or empty done states stop the start with the variable's name.
  const taskReminders = taskReminderConfig();
  // PostgreSQL is the core database (DEV-PLAN round 4): fail fast with a clear hint rather
  // than limping along and failing confusingly on the first request.
  await ensurePgReachable().catch((err: Error) => {
    throw new Error(`${err.message}\n(server refusing to start — ${productName()}'s storage layer requires PostgreSQL)`);
  });
  await runMigrations(getPool());
  await interruptImportJobs();
  background.stopTransferCleanup = await startTransferCleanup();
  const auditRetention = new AuditRetention(app.log);
  await auditRetention.start();
  background.stopAuditRetention = () => auditRetention.stop();
  app.addHook('onClose', () => auditRetention.stop());
  await loadAuthorization();
  // Better Auth checks its tables against migration 050 here, not on the first sign-in.
  await getAuth().$context;
  await rekeyEntraAccounts();
  await backfillPinnedAdmissions();
  await refreshEmailProofsAtStartup();
  // A `running` ai_runs row with no in-memory RunState behind it (runs.ts) is
  // a run this process died mid-turn — mark it `error` so it doesn't sit
  // "running" forever after a restart (05.09.2026, continuous runs).
  await assistantRuns.recoverAfterRestart();

  // Redis is best-effort (transient-only: rate limiting, advisory locks) — instantiate it but
  // never block boot on it; server/db/redis.ts degrades every caller gracefully if it's down.
  getRedis();

  await app.register(fastifyCors, { origin: true, exposedHeaders: ['WWW-Authenticate'] });
  // Public demo (FOLIO_DEMO_MODE): a much smaller cap (FOLIO_DEMO_MAX_UPLOAD_MB, default 5).
  await app.register(fastifyMultipart, { limits: { fileSize: demoMaxUploadBytes() ?? 50 * 1024 * 1024 } });
  // Populates request.cookies for every route (public and protected) — /api/auth/state
  // needs to read the session cookie without requiring one, so this is registered globally
  // rather than only inside the protected scope below.
  await app.register(fastifyCookie);

  await registerAuthorizationRoutes(app);

  // --- Public: no session needed (server/publicRoutes.ts) ------------------
  registerThemeRoutes(app);
  await registerPublicRoutes(app);

  // --- MCP (round 7): tokens ONLY, cookie sessions rejected ----------------
  // Registered outside the protected scope below (which accepts cookie OR
  // PAT) — this mount asks Identity for its own `mcp` surface instead of
  // requireIdentity, since MCP must reject a cookie session. Stateless Streamable HTTP (no sessionIdGenerator): a
  // fresh McpServer + transport per POST, matching the SDK's own reference
  // implementation (dist/esm/examples/server/simpleStatelessStreamableHttp.js)
  // — see server/mcp.ts's module doc comment for why not one shared instance.
  registerMcpRoutes(app);

  // --- Everything else: an identity required -------------------------------
  // A Fastify child scope, not registration order, is what actually exempts
  // the routes above: onRequest hooks apply to every route in this scope
  // (and its children) regardless of where in the file they're registered,
  // so `requireIdentity` must live on its OWN scope that the public routes
  // are never part of. It also refuses cross-origin cookie writes (CSRF).
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    // After the body is read: the signed-in user is the actor of every page save this request makes (server/tasks/saveActor.ts).
    protectedScope.addHook('preValidation', bindSaveActor);

    // /files/<space>/... (share-token-or-session) and /a/:sha/:filename (fully
    // public) both moved OUT of this scope in round 8's follow-up — see the
    // dedicated filesScope above and the public /a/ route above that, plus
    // their doc comments for why each had to leave this blanket-requireIdentity
    // scope specifically.

    registerProtectedAuthRoutes(protectedScope);
    registerRoutes(protectedScope);
    registerHtmlArtifactRoutes(protectedScope);
    // R26/R23/R27: each round owns its own route module (server/tables,
    // server/export, server/access) instead of growing server/routes.ts —
    // see DEV-PLAN.md's "Round 26" for why (that file is the single biggest
    // source of merge conflicts across parallel rounds). One line each, added
    // once by the orchestrator; the round's own agents never touch this file.
    registerTableRoutes(protectedScope);
    registerFormRoutes(protectedScope);
    registerExportRoutes(protectedScope);

    registerPublicSiteAdminRoutes(protectedScope);
    // 14.10.2026: GET/PUT /api/spaces/:space/appearance and its assets — the space's `.folio/` folder.
    registerSpaceAppearanceRoutes(protectedScope);
    registerPropertiesRoutes(protectedScope);
    // 16.10.2026: Obsidian Bases — a `.base` page's rows, its YAML, the visual editor's writes, ```base blocks.
    registerBaseRoutes(protectedScope);
    // 16.10.2026: the shared page timer — state in memory, fan-out over the /events socket (server/pageTimer.ts).
    registerPageTimerRoutes(protectedScope);
    registerSpaceFilesRoutes(protectedScope);
    registerTrashRoutes(protectedScope);
    registerShareLinkListRoutes(protectedScope);
    registerPageChangeRoutes(protectedScope);
    // Comment threads on document pages (ADR 0017): rows in Postgres, nothing in the Markdown.
    registerCommentRoutes(protectedScope);
    registerAssistantRoutes(protectedScope);
    registerAssistantAdminRoutes(protectedScope);
    registerNotificationRoutes(protectedScope);
    // 14.10.2026 (Obsidian wave 3): tag pages + rename, and the person's saved searches.
    registerTagRoutes(protectedScope);
    registerSavedSearchRoutes(protectedScope);
    registerMarkdownImportRoutes(protectedScope);
    // ADR 0028: the Entra directory sync's status and Sync now.
    registerEntraSyncRoutes(protectedScope);
    registerIntegrationHealthRoutes(protectedScope);
    registerInstanceLanguageRoutes(protectedScope);
    registerActivityRoutes(protectedScope);
  });

  // Production: the built SPA is served by this same process (Docker image has no
  // separate web server). Static assets under /assets/* plus an index.html fallback
  // for client-side routes; API/collab/files/asset routes above always win because
  // the fallback only runs from the not-found handler.
  if (process.env.NODE_ENV === 'production') {
    const distRoot = path.resolve(import.meta.dirname, '../web/dist');
    // `/` and `/index.html` are the one static file that must be rewritten per
    // request (link-preview meta, pageMeta.ts): answer them here, before the
    // static plugin's own routes are registered below.
    app.addHook('onRequest', async (request, reply) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') return;
      const pathname = request.url.split('?')[0];

      if (pathname !== '/' && pathname !== '/index.html') return;
      const origin = `${request.protocol}://${request.hostname}`;
      // On a site's own host '/' is the site's home page: its SEO head (publicSiteMeta.ts).
      const head = await resolvePublicSiteHead(request.hostname, '/', origin);

      const html = renderIndexHtml(
        fs.readFileSync(path.join(distRoot, 'index.html'), 'utf8'),
        origin,
        '/',
        head ? head.site : await publicSiteForShell(request.hostname, '/'),
      );

      return reply.status(head?.status ?? 200).header('Cache-Control', 'no-cache').type('text/html; charset=utf-8').send(html);
    });
    await app.register(fastifyStatic, spaStaticOptions(distRoot));
    spaFallbackRoot = distRoot;
  }

  collab.initCollab();

  if (isDemoMode() && trustProxy === false) {
    app.log.warn('demo mode without TRUST_PROXY: behind a reverse proxy every visitor shares one IP, so the login rate limit (10/min) is shared by all. Set TRUST_PROXY=true.');
  }

  await app.listen({ port: PORT, host: process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1' });
  background.stopOcrWorker = startOcrWorker(app.log);
  background.stopEntraSync = startEntraSync();

  if (taskReminders) background.stopTaskReminders = startTaskReminders(taskReminders);
  // ADR 0025 R4: every dirty page of this database converges, also one a crashed replica left behind.
  startSweeper();
  collab.attachToServer(app.server);
  // Round 31: a second 'upgrade' listener — the /events socket. Both return
  // early for a path that is not theirs, so the order here does not matter (see notifications/socket.ts).
  notificationSocket.attachToServer(app.server);
  // The sidebar's live "tree changed" signal rides on that same socket — see server/treeSignal.ts.
  // Not awaited past its first attempt and never fatal: without it the sidebar still refetches on focus and by the poll.
  await startTreeSignal();


}

// A rejection nobody handled used to end the process silently from Node's side
// and invisibly from ours (no host logs reachable). Record it; don't die for it.
process.on('unhandledRejection', (reason) => {
  // eslint-disable-next-line no-console
  console.error('[process] unhandled rejection:', reason);
});

// A genuine uncaught exception leaves the process in an unknown state, so it
// still exits — but only after saying what it was.
process.on('uncaughtException', (err) => {
  // eslint-disable-next-line no-console
  console.error('[process] uncaught exception:', err);
  // Sentry has already queued it (its own handler runs first); give it and the ended spans a moment to leave.
  void Promise.allSettled([flushTelemetry(2000), flushSentry(2000)]).finally(() => process.exit(1));
});

const background: BackgroundWork = {};

process.on('SIGINT', () => void shutdown(app, 'SIGINT', background));

process.on('SIGTERM', () => void shutdown(app, 'SIGTERM', background));

main().catch((err) => {
  app.log.error(err);
  process.exit(1);
});
