/**
 * Security review F-05 — the assistant must not load another space's `.agent`
 * rules (or anything else keyed by a client-supplied `space`) for a user who
 * cannot read that space.
 *
 * The hole: POST /api/assistant/runs (and the compatibility POST
 * /chat/stream) took `space` from the request body and handed it to startRun;
 * preparing the conversation workspace then called buildAgentContext(space)
 * with no user and no membership check, so any signed-in user who knew a
 * private space's slug got that space's `.agent` pages written into their own
 * conversation workspace and sent to the model provider.
 *
 * Everything below runs against real PostgreSQL, the real routes, the real
 * RunManager and the real workspace code. Only the Cursor SDK (`@cursor/sdk`)
 * is mocked, so "the provider was never called" is a plain assertion on the
 * mock, and no API key or network is ever involved.
 */
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, expect } from "vitest";
import type { User } from "../../../shared/contracts.js";
import { sessionHeadersFor } from "../../auth/testSessions.js";
import { assistantStore, authStore, buildAgentContextSpy, buildApp, exists, realNodeVersions, runs, sdkMock, stateDir, storage, treeContains, workspace, workspaceRoot } from './common0.js';

  export let teardownSchema: () => Promise<void>;

  export let app: FastifyInstance;

  export const stamp = Date.now();


  // Space A: alice's. Space B: private, bob's, has .agent rules. Space C: visible to the whole instance.
  export let alice: User;

  export let bob: User;

  export let vic: User;

  export let eve: User;

  export let aliceHeaders: Record<string, string>;

  export let bobHeaders: Record<string, string>;

  export let vicHeaders: Record<string, string>;

  export let eveHeaders: Record<string, string>;

  export let slugA: string;

  export let slugB: string;

  export let slugC: string;

  export let pageInA: string;

  export let pageInB: string;


  export const markerA = `RULES-MARKER-A-${stamp}`;

  export const markerB = `RULES-MARKER-B-${stamp}`;

  export const markerBRestricted = `RULES-MARKER-B-RESTRICTED-${stamp}`;

  export const markerC = `RULES-MARKER-C-${stamp}`;

  export const createdSpaces: string[] = [];


  export const cookieFor = async (user: User): Promise<Record<string, string>> => await sessionHeadersFor(user.id);


  export function postRun(cookie: Record<string, string>, body: Record<string, unknown>, url = '/api/assistant/runs') {
    return app.inject({ method: 'POST', url, payload: { message: 'What are the rules here?', runMode: 'ask', startNew: true, ...body }, headers: { ...cookie } });
  }


  export async function addAgentRule(space: string, title: string, body: string) {
    return storage.createPage({ space, parentPath: '.agent', title, kind: 'doc' }, { docBody: body });
  }


  /** The directory under which every workspace of one user lives (resolveConversationWorkspace = <root>/<hash(user)>/<hash(conversation)>). */
  export const userWorkspaceDir = (user: User): string => path.dirname(workspace.resolveConversationWorkspace(user.id, 'any'));

  export const conversationCount = async (user: User): Promise<number> => (await assistantStore.listConversations(user.id, 100)).length;

  export const snapshot = async (user: User) => ({ conversations: await conversationCount(user), hadWorkspaceDir: await exists(userWorkspaceDir(user)) });


  /** The whole "nothing happened" contract for a refused request, against a snapshot taken before it. */
  export async function expectNothingStarted(user: User, secretMarker: string, before: Awaited<ReturnType<typeof snapshot>>) {
    expect(buildAgentContextSpy).not.toHaveBeenCalled();
    expect(sdkMock.send).not.toHaveBeenCalled();
    expect(sdkMock.resume).not.toHaveBeenCalled();
    expect(sdkMock.create).not.toHaveBeenCalled();
    expect(await treeContains(userWorkspaceDir(user), secretMarker)).toBe(false);
    expect(await exists(userWorkspaceDir(user))).toBe(before.hadWorkspaceDir);
    expect(await conversationCount(user)).toBe(before.conversations);
    expect(runs.getActiveRunForUser(user.id)).toBeNull();
  }



export function fixture1():void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();

    const mk = (name: string) => authStore.createUser({ email: `f05-${name}-${stamp}@test.local`, name, isAdmin: false });
    [alice, bob, vic, eve] = await Promise.all([mk('alice'), mk('bob'), mk('vic'), mk('eve')]);
    [aliceHeaders, bobHeaders, vicHeaders, eveHeaders] = await Promise.all([cookieFor(alice), cookieFor(bob), cookieFor(vic), cookieFor(eve)]);
    // Every instance starts with the assistant off (ADR 0016); these are Cursor runs.
    await (await import('../runtimePolicy.js')).savePolicy({ runtime: 'cursor' }, alice.id);

    const spaceA = await storage.createSpace(`F05 Alpha ${stamp}`, alice.id);
    const spaceB = await storage.createSpace(`F05 Bravo ${stamp}`, bob.id);
    const spaceC = await storage.createSpace(`F05 Common ${stamp}`, bob.id);
    [slugA, slugB, slugC] = [spaceA.slug, spaceB.slug, spaceC.slug];
    createdSpaces.push(slugA, slugB, slugC);

    await authStore.setMembership(slugA, alice.id, 'editor');
    await authStore.setMembership(slugB, bob.id, 'admin');
    await authStore.setMembership(slugB, vic.id, 'viewer');
    await authStore.setMembership(slugC, bob.id, 'admin');
    await authStore.setSpaceVisibility(slugC, 'instance');

    pageInA = (await storage.createPage({ space: slugA, parentPath: '', title: 'Alpha notes', kind: 'doc' })).id;
    pageInB = (await storage.createPage({ space: slugB, parentPath: '', title: 'Bravo notes', kind: 'doc' })).id;
    await addAgentRule(slugA, 'Tone', `Be brief. ${markerA}`);
    await addAgentRule(slugB, 'Tone', `Never mention the budget. ${markerB}`);
    await addAgentRule(slugC, 'Tone', `Answer in plain words. ${markerC}`);

    app = await buildApp();
  });


  afterAll(async () => {
    await app?.close();

    for (const slug of createdSpaces) await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
    delete process.env.CURSOR_API_KEY;
    Object.defineProperty(process, 'versions', { value: realNodeVersions, configurable: true });
    await fs.rm(workspaceRoot, { recursive: true, force: true }).catch(() => {});
    await fs.rm(stateDir, { recursive: true, force: true }).catch(() => {});
  });


  beforeEach(() => {
    buildAgentContextSpy.mockClear();
    sdkMock.send.mockClear();
    sdkMock.resume.mockClear();
    sdkMock.create.mockClear();
    sdkMock.configure.mockClear();
    sdkMock.prompts.length = 0;
  });
}

import { setUpTestSchema, deleteTestSpace } from './common0.js';
