import type { FastifyInstance } from 'fastify';
import { registerAssetRoutes } from './routesAssets.js';
import { registerFilePageDownload } from './filePageDownload.js';
import { registerPagePutRoute } from './pagePutRoute.js';
import { registerInviteRoutes } from './inviteRoutes.js';
import { registerImportRoutes } from './confluenceImportRoutes.js';
import { registerAdminSpaceRoutes } from './adminSpaces.js';
import { registerSpaceRoutes } from './spaceRoutes.js';
import { registerPageRoutes } from './pageRoutes.js';
import { registerPageStructureRoutes } from './pageStructureRoutes.js';
import { registerPageIndexRoutes } from './pageIndexRoutes.js';
import { registerPageHistoryRoutes } from './pageHistoryRoutes.js';
import { registerPageShareRoutes } from './shareRoutes.js';
import { registerSearchRoutes } from './searchRoutes.js';

/**
 * Round 29: the shape every board write on this file funnels through — the
 * authenticated PUT below, the share-link edit PUT, and restore-to-sha. A
 * live collab room is authoritative when one is open (an editor with the tab
 * open, or a guest connected through an edit-mode share — both open the SAME
 * /collab room, see collab.ts's attachToServer): route the incoming svg's
 * scene through collab.editBoardScene so the open room (and everyone in it)
 * sees the write immediately, instead of writing straight to the file and
 * leaving the live room to silently diverge from what's now on disk. No live
 * room -> the original direct file write, `force` and all.
 *
 * Deliberately does NOT thread `force` through the live-room path:
 * editBoardScene's blank-overwrite guard is the same one writeBoardSvg has
 * always had, and this round's whole point is that guard must stay active
 * on every board write path, not just the disk-direct one.
 */

/**
 * Registered inside index.ts's protected scope (the onRequest hook there
 * already guarantees request.authUser is set before any of these run — see
 * requireSpaceRole/requirePageRole in auth/session.ts for the per-route
 * viewer/editor role checks layered on top of that blanket session guard).
 */
export function registerRoutes(app: FastifyInstance): void {
  // Invitations: inviteRoutes.ts.
  registerInviteRoutes(app);
  registerImportRoutes(app);
  registerSpaceRoutes(app);

  /**
   * Round 22: EVERY space (regardless of the caller's own membership) with
   * per-space members+roles — instance-admin only, unlike the plain
   * /api/spaces above. Returns a BARE ARRAY (not {spaces: [...]}) — matches
   * what the SHELL-side admin/spaces page was already built against.
   */
  // Incident 15.09: boot-time indexing now runs in the background (server/bootScan.ts);
  // this is how an instance admin sees which space, if any, failed to index — the
  // host's own logs aren't reachable from here.

  registerAdminSpaceRoutes(app);

  registerAssetRoutes(app);

  /**
   * Scan settings (Obsidian vault compatibility): the space's extra ignore
   * list and its light-footprint flag. Space admin, like asset-mode — both
   * decide what Sotai indexes / writes in the repository. A changed ignore
   * list rescans the space before this answers (storage.setSpaceScanSettings).
   */

  registerPageRoutes(app);
  registerFilePageDownload(app);
  registerPagePutRoute(app);
  registerPageStructureRoutes(app);
  registerPageIndexRoutes(app);
  registerPageHistoryRoutes(app);
  registerPageShareRoutes(app);
  registerSearchRoutes(app);
}
