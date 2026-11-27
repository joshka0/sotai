import { recordContentRead } from './authorization/readAudit.js';
import { requestFrom as auditRequest } from './authorization/identity.js';
import type { FastifyInstance } from 'fastify';
import { z } from "zod";
import type { User, SpaceRole, SpaceVisibility } from "../shared/contracts.js";
import * as storage from "./storage.js";
import * as authzResources from "./authorization/resources.js";
import * as authzStore from "./authorization/store.js";
import { actorFrom as authzActor } from "./authorization/identity.js";
import { notFound } from "./errors.js";
import { parseBody } from "./validate.js";
import * as session from "./auth/session.js";
import { assertNotDemoAccount } from "./demo.js";
import * as authStore from "./auth/store.js";
import { buildSpaceZip } from "./export/spaceZip.js";

/** One member entry as GET /api/admin/spaces reports it — flat (userId/name/email/username?/role), NOT the nested {user, role} shape SpaceMemberInfo uses for the existing members dialog. No shared/contracts.ts type for either shape of this endpoint yet — see the SERVER-round-22 report for what to add there. */
export interface AdminSpaceMember {
    userId: string;
    name: string;
    email: string;
    username?: string;
    role: SpaceRole;
}

/** One space as GET /api/admin/spaces reports it. The route returns a BARE ARRAY of these (no {spaces:...} wrapper) — matches what the SHELL-side admin/spaces page was already built against. */
export interface AdminSpaceInfo {
    slug: string;
    name: string;
    pageCount: number;
    members: AdminSpaceMember[];
    /** Round 27 (access and rights) point-edit, spec-access.md §8: this is metadata an instance-admin needs to manage access, not content, so /api/admin/spaces keeps working without a membership even though content routes no longer do. */
    visibility: SpaceVisibility;
    /** Round 27: members.filter(m => m.role === 'admin').length, precomputed so the UI can warn "this space has only one admin" without recomputing it client-side. */
    adminCount: number;
}

/** Exported (not just inline in the route below) so it's directly unit-testable without a Fastify app/HTTP layer — see server/routes.test.ts. */
export async function buildAdminSpacesList(user: User): Promise<AdminSpaceInfo[]> {
    const spaces = await storage.listSpaces();
    const result: AdminSpaceInfo[] = [];

    for (const s of spaces) {
        if (!await session.effectiveRole(user, s.slug))
            continue;
        const members = await authStore.listMembersWithDetails(s.slug);

        const flatMembers = members.map((m) => {
            const flat: AdminSpaceMember = { userId: m.user.id, name: m.user.name, email: m.user.email, role: m.role };

            if (m.user.username)
                flat.username = m.user.username;

            return flat;
        });

        result.push({
            slug: s.slug,
            name: s.name,
            pageCount: (await session.readablePageIds(user, s.slug)).size,
            members: flatMembers,
            visibility: s.visibility ?? 'private',
            adminCount: flatMembers.filter((m) => m.role === 'admin').length,
        });
    }

    return result;
}

export const renameSpaceBodySchema = z.object({
    name: z.string().trim().min(1).max(200),
});

export function registerAdminSpaceRoutes(app: FastifyInstance): void {
    app.get('/api/admin/spaces', async (request) => {
        // Cookie-only, like every other admin endpoint (DEV-PLAN round 7:
        // "Admin endpoints are NOT available to a PAT whatever its scope") — this one
        // returns every space on the instance WITH its member list, i.e. exactly
        // the reconnaissance a stolen read-scoped token should never get.
        session.requireCookieAuth(request);
        session.requireInstanceAdmin(request);

        return buildAdminSpacesList(request.authUser!);
    });
    app.get('/api/admin/spaces/:space/export.zip', async (request, reply) => {
        session.requireCookieAuth(request);
        session.requireInstanceAdmin(request);

        const { space } = request.params as {
            space: string;
        };

        await session.requireSpaceRole(request, space, 'viewer');
        const readable = await session.readablePageIds(request.authUser!, space);

        if ((await storage.listEntries(space)).some(entry => !readable.has(entry.id)))
            throw notFound('space');
        const archive = await buildSpaceZip(space);
        await recordContentRead(await auditRequest(request), [space, ...(await storage.listEntries(space)).map(entry => entry.id)]);
        reply.header('Content-Type', 'application/zip');
        reply.header('Content-Disposition', `attachment; filename="${space}.zip"`);
        reply.header('Cache-Control', 'no-store');

        return reply.send(archive);
    });
    app.patch('/api/admin/spaces/:space', async (request) => {
        assertNotDemoAccount(request.authUser!, 'Renaming a space');
        session.requireCookieAuth(request);
        session.requireWriteScope(request);
        const admin = session.requireInstanceAdmin(request);

        const { space } = request.params as {
            space: string;
        };

        const body = parseBody(renameSpaceBodySchema, request.body);
        await session.requireSpaceRole(request, space, 'editor');

        const result = await authzStore.transaction(async () => {
            const result = await storage.renameSpace(space, body.name);
            const node = (await authzStore.node(space))!;
            await authzStore.saveNode({ ...node, name: body.name });

            return result;
        });

        return result;
    });
    app.delete('/api/admin/spaces/:space', async (request) => {
        assertNotDemoAccount(request.authUser!, 'Deleting a space');
        session.requireCookieAuth(request);
        const admin = session.requireInstanceAdmin(request);
        session.requireWriteScope(request);

        const { space } = request.params as {
            space: string;
        };

        if (!(await storage.spaceExists(space)))
            throw notFound('space');
        await authzResources.remove(await authzActor(request), space, admin);

        return { ok: true };
    });
}
