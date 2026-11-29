/**
 * PUT /api/pages/:id: a save of one page's body, or of its order, icon and
 * cover alone, per kind. Every answer reads the page after its index ran
 * (content/savedPage.ts, ADR 0025).
 */
import type { FastifyInstance } from 'fastify';
import { updatePageBodySchema } from '../shared/contracts.js';
import { isFormParseError, parseFormFile } from '../shared/forms/index.js';
import * as session from './auth/session.js';
import * as collab from './collab.js';
import { savedMeta } from './content/savedPage.js';
import { badRequest } from './errors.js';
import { writeBoardSvgLiveAware } from './routesLive.js';
import * as storage from './storage.js';
import { parseBody, queryString } from './validate.js';

export function registerPagePutRoute(app: FastifyInstance): void {
  app.put('/api/pages/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseBody(updatePageBodySchema, request.body);
    const entry = await session.requirePageRole(request, id, 'editor');
    session.requireWriteScope(request);
    const user = request.authUser!;

    if (entry.kind === 'doc') {
      if (body.markdown === undefined && body.icon === undefined && body.cover === undefined && body.order === undefined) {
        throw badRequest('markdown is required for a document page');
      }

      if (body.markdown === undefined) {
        // icon/cover/order-only update (round 5 picker; round 22 tree "Up/Down"):
        // body untouched, immediate persist — neither icon/cover nor order is part of
        // the Yjs body, so none of this would otherwise ever flow through write-back.
        // Absent keeps the committed value, null clears it: resolved under the content row lock.
        if (body.order !== undefined) await storage.setDocOrder(entry, body.order);
        await storage.setDocIconCover(entry, body.icon, body.cover);

        return savedMeta(id, storage.toPageMeta(entry));
      }

      // A submitted front matter block is split and checked at the save boundary (content/docBodySave.ts).
      // `order` alongside a real markdown edit is not a case the UI actually produces
      // (SHELL's tree reorder always sends order alone, same shape as an icon/cover-only
      // PUT) — not handled in this branch, same as icon/cover's own precedent above only
      // fully applies to the no-markdown path.
      const result = await collab.editDocBody(id, body.markdown, body.icon, body.cover);

      return result;
    }

    // Round FORMS: a form has no collab room (see storage.ts's "no live
    // collab room" note) — its own definition editor sends the WHOLE file
    // (frontmatter + body) as `markdown`, the same "normal page PUT" shape a
    // doc's icon-picker frontmatter block already uses, and this is always a
    // direct write. `id`/`table` in the submitted doc are ignored — see
    // storage.writeFormDoc's own doc comment for why.
    if (entry.kind === 'form') {
      if (body.markdown === undefined && body.icon === undefined && body.order === undefined) {
        throw badRequest('markdown is required for a form page');
      }

      if (body.markdown === undefined) {
        if (body.order !== undefined) await storage.setFormOrder(entry, body.order);

        if (body.icon !== undefined) await storage.setFormIcon(entry, body.icon ?? undefined);

        return savedMeta(id, storage.toPageMeta(entry));
      }

      const parsedForm = parseFormFile(body.markdown);

      if (isFormParseError(parsedForm)) throw badRequest(`form file is invalid: ${parsedForm.message}`);
      const result = await storage.writeFormDoc(id, parsedForm);

      return result;
    }


    if (body.svg === undefined && (body.order !== undefined || body.icon !== undefined)) {
      const [setOrder, setIcon] = entry.kind === 'board' ? [storage.setBoardOrder, storage.setBoardIcon]
        : entry.kind === 'pdf' || entry.kind === 'office' || entry.kind === 'base' || entry.kind === 'artifact' ? [storage.setBinaryPageOrder, storage.setBinaryPageIcon]
        : [storage.setTableOrder, storage.setTableIcon];

      if (body.order !== undefined) await setOrder(entry, body.order);

      if (body.icon !== undefined) await setIcon(entry, body.icon ?? undefined);

      return savedMeta(id, storage.toPageMeta(entry));
    }

    if (entry.kind === 'base') throw badRequest('a base is edited through PUT /api/pages/:id/base');

    if (body.svg === undefined) {
      throw badRequest('svg is required for a board page');
    }

    // (a table reaching this line with an svg still falls through to
    // writeBoardSvg's own `page is not a board` 400, exactly as before)
    const force = queryString(request.query, 'force') === '1';
    // Round 29: through the live Y.Doc when a room is open (an editor with the
    // board open in another tab, an agent's concurrent MCP edit) — see
    // writeBoardSvgLiveAware's doc comment.
    const result = await writeBoardSvgLiveAware(id, body.svg, force);

    return result;
  });
}
