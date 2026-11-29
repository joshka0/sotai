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
import { expect, it } from "vitest";
import { alice, aliceHeaders, bob, bobHeaders, cookieFor, eve, eveHeaders, expectNothingStarted, markerA, markerB, markerC, pageInA, postRun, slugA, slugB, slugC, snapshot, stamp } from './fixture1.js';
import { agentContext, allPrompts, assistantStore, authStore, buildAgentContextSpy, runs, sdkMock, session, treeContains, waitForRunDone, workspace, workspaceRoot } from './common0.js';












export function cases1_0():void {


  // -------------------------------------------------------------------------
  // The exploit, on both entry points
  // -------------------------------------------------------------------------

  it('POST /runs: a member of space A only cannot start a run in private space B — refused before B is read, before any workspace, before the provider', async () => {
    const before = await snapshot(alice);
    const res = await postRun(aliceHeaders, { space: slugB });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'space not found' });
    await expectNothingStarted(alice, markerB, before);
  });


  it('POST /chat/stream (compatibility route): same refusal, same nothing-started contract', async () => {
    const before = await snapshot(alice);
    const res = await postRun(aliceHeaders, { space: slugB }, '/api/assistant/chat/stream');

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'space not found' });
    await expectNothingStarted(alice, markerB, before);
  });


  it('the refusal is identical for a private space and for a slug that does not exist (no existence oracle)', async () => {
    const privateRes = await postRun(aliceHeaders, { space: slugB });
    const missingRes = await postRun(aliceHeaders, { space: `no-such-space-${stamp}` });

    expect(privateRes.statusCode).toBe(missingRes.statusCode);
    expect(privateRes.json()).toEqual(missingRes.json());
    expect(privateRes.statusCode).toBe(404);
  });


  it('an explicit conversationId does not get around the check: continuing a conversation of A with space B is refused and leaves the conversation untouched', async () => {
    const first = await postRun(aliceHeaders, { space: slugA });
    expect(first.statusCode).toBe(202);
    const { conversationId, runId } = first.json() as { conversationId: string; runId: string };
    await waitForRunDone(runId);
    const messagesBefore = (await assistantStore.listMessages(conversationId)).length;
    buildAgentContextSpy.mockClear();
    sdkMock.send.mockClear();

    for (const url of ['/api/assistant/runs', '/api/assistant/chat/stream']) {
      const res = await postRun(aliceHeaders, { space: slugB, conversationId, startNew: false }, url);
      expect(res.statusCode, url).toBe(404);
    }

    expect(buildAgentContextSpy).not.toHaveBeenCalled();
    expect(sdkMock.send).not.toHaveBeenCalled();
    expect((await assistantStore.listMessages(conversationId)).length).toBe(messagesBefore);
    expect(runs.getActiveRunForConversation(conversationId)).toBeNull();
    expect(await treeContains(workspaceRoot, markerB)).toBe(false);
  });


  it('a space revoked after the conversation began: the next request is refused, and a later run elsewhere rewrites the rules file (no stale rules reach the model)', async () => {
    const dana = await authStore.createUser({ email: `f05-dana-${stamp}@test.local`, name: 'Dana', isAdmin: false });
    const danaHeaders = await cookieFor(dana);
    await authStore.setMembership(slugB, dana.id, 'viewer');

    const first = await postRun(danaHeaders, { space: slugB });
    expect(first.statusCode).toBe(202);
    const { conversationId, runId } = first.json() as { conversationId: string; runId: string };
    await waitForRunDone(runId);
    const rulesFile = path.join(workspace.resolveConversationWorkspace(dana.id, conversationId), '.folio', 'context', 'agent-rules.md');
    expect(await fs.readFile(rulesFile, 'utf8')).toContain(markerB);

    await authStore.removeMembership(slugB, dana.id);
    sdkMock.prompts.length = 0;
    sdkMock.send.mockClear();
    buildAgentContextSpy.mockClear();

    const refused = await postRun(danaHeaders, { space: slugB, conversationId, startNew: false });
    expect(refused.statusCode).toBe(404);
    expect(sdkMock.send).not.toHaveBeenCalled();

    // Same conversation, a space she has no rules in at all: the file is rewritten, B's text is gone.
    const again = await postRun(danaHeaders, { space: null, conversationId, startNew: false });
    expect(again.statusCode).toBe(202);
    await waitForRunDone((again.json() as { runId: string }).runId);
    expect(await fs.readFile(rulesFile, 'utf8')).not.toContain(markerB);
    expect(allPrompts()).not.toContain(markerB);
  });


  // -------------------------------------------------------------------------
  // What must keep working
  // -------------------------------------------------------------------------

  it('a started run records the space, the page and the user message it began with (analytics context)', async () => {
    const res = await postRun(aliceHeaders, { space: slugA, currentPath: `/s/${slugA}/p/${pageInA}` });
    expect(res.statusCode).toBe(202);
    const { runId, conversationId } = res.json() as { runId: string; conversationId: string };
    await waitForRunDone(runId);

    const { query } = await import('../../db/pool.js');

    const [row] = await query<{ space: string | null; page_id: string | null; user_message_id: string | null }>(
      'SELECT space, page_id, user_message_id FROM ai_runs WHERE id = $1',
      [runId],
    );

    expect(row?.space).toBe(slugA);
    const messages = await assistantStore.listMessages(conversationId);
    expect(row?.user_message_id).toBe(messages.find((m) => m.role === 'user')?.id);
  });


  it('a member of B still gets B\'s rules — in the model request and in the conversation workspace', async () => {
    const res = await postRun(bobHeaders, { space: slugB });
    expect(res.statusCode).toBe(202);
    const { conversationId, runId } = res.json() as { conversationId: string; runId: string };
    await waitForRunDone(runId);

    expect(sdkMock.prompts).toHaveLength(1);
    expect(sdkMock.prompts[0]).toContain(markerB);
    expect(sdkMock.prompts[0]).not.toContain(markerA);
    const rulesFile = path.join(workspace.resolveConversationWorkspace(bob.id, conversationId), '.folio', 'context', 'agent-rules.md');
    expect(await fs.readFile(rulesFile, 'utf8')).toContain(markerB);
  });


  it('a member of A gets A\'s rules and nothing from B (also through the compatibility route)', async () => {
    const res = await postRun(aliceHeaders, { space: slugA }, '/api/assistant/chat/stream');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('"type":"complete"');

    expect(sdkMock.prompts).toHaveLength(1);
    expect(sdkMock.prompts[0]).toContain(markerA);
    expect(allPrompts()).not.toContain(markerB);
  });


  it('a request without a space still works and carries no rules', async () => {
    const res = await postRun(aliceHeaders, {});
    expect(res.statusCode).toBe(202);
    await waitForRunDone((res.json() as { runId: string }).runId);

    expect(sdkMock.prompts).toHaveLength(1);
    expect(allPrompts()).not.toContain(markerA);
    expect(allPrompts()).not.toContain(markerB);
    expect(allPrompts()).not.toContain(markerC);
  });


  it('an instance-visible space works for a non-member exactly as the access model says (implicit viewer): its rules load; a private space still does not', async () => {
    // eve has no membership anywhere.
    expect(await session.effectiveRole(eve, slugC)).toBe('viewer');
    expect(await session.effectiveRole(eve, slugB)).toBeUndefined();

    const ok = await postRun(eveHeaders, { space: slugC });
    expect(ok.statusCode).toBe(202);
    await waitForRunDone((ok.json() as { runId: string }).runId);
    expect(allPrompts()).toContain(markerC);

    buildAgentContextSpy.mockClear();
    const denied = await postRun(eveHeaders, { space: slugB });
    expect(denied.statusCode).toBe(404);
    expect(buildAgentContextSpy.mock.calls.flat()).not.toContain(slugB);
    expect(allPrompts()).not.toContain(markerB);

    // Visibility flips back to private: the very same request is now refused.
    await authStore.setSpaceVisibility(slugC, 'private');

    try {
      const after = await postRun(eveHeaders, { space: slugC });
      expect(after.statusCode).toBe(404);
    } finally {
      await authStore.setSpaceVisibility(slugC, 'instance');
    }
  });


  it('a disabled user gets nothing, not even from an instance-visible space', async () => {
    const gone = await authStore.createUser({ email: `f05-gone-${stamp}@test.local`, name: 'Gone', isAdmin: false });
    await authStore.setMembership(slugB, gone.id, 'viewer');
    await expect(agentContext.buildAgentContext({ ...gone, disabled: true }, slugB, 'http://localhost')).rejects.toMatchObject({ status: 404 });
    await expect(agentContext.buildAgentContext({ ...gone, disabled: true }, slugC, 'http://localhost')).rejects.toMatchObject({ status: 404 });
  });
}
