import { expect, it, vi } from "vitest";
import { addAgentRule, alice, aliceHeaders, bob, markerB, markerBRestricted, pageInA, pageInB, postRun, slugA, slugB, snapshot, stamp, userWorkspaceDir, vic, vicHeaders } from './fixture1.js';
import { agentContext, allPrompts, assistantStore, buildAgentContextSpy, exists, pageAccess, runs, sdkMock, storage, treeContains, waitForRunDone, workspace, workspaceRoot } from './common0.js';







export function cases1_1():void {


  // -------------------------------------------------------------------------
  // pageId must belong to the space
  // -------------------------------------------------------------------------

  it('a pageId from another space is refused, whether the space is one the caller can read or not', async () => {
    const before = await snapshot(alice);
    const mismatch = await postRun(aliceHeaders, { space: slugA, pageId: pageInB });
    expect(mismatch.statusCode).toBe(404);
    expect(mismatch.json()).toEqual({ error: 'page not found' });

    const viaOtherSpace = await postRun(aliceHeaders, { space: slugB, pageId: pageInB });
    expect(viaOtherSpace.statusCode).toBe(404);
    expect(viaOtherSpace.json()).toEqual({ error: 'space not found' });

    const compat = await postRun(aliceHeaders, { space: slugA, pageId: pageInB }, '/api/assistant/chat/stream');
    expect(compat.statusCode).toBe(404);

    expect(buildAgentContextSpy).not.toHaveBeenCalled();
    expect(sdkMock.send).not.toHaveBeenCalled();
    expect(await treeContains(userWorkspaceDir(alice), markerB)).toBe(false);
    expect(await snapshot(alice)).toEqual(before);
  });


  it('an unknown pageId and a pageId without a space are refused too; a pageId that belongs to the space is fine', async () => {
    const unknown = await postRun(aliceHeaders, { space: slugA, pageId: '00000000-0000-4000-8000-000000000000' });
    expect(unknown.statusCode).toBe(404);

    const noSpace = await postRun(aliceHeaders, { pageId: pageInA });
    expect(noSpace.statusCode).toBe(400);

    expect(sdkMock.send).not.toHaveBeenCalled();

    const fine = await postRun(aliceHeaders, { space: slugA, pageId: pageInA });
    expect(fine.statusCode).toBe(202);
    await waitForRunDone((fine.json() as { runId: string }).runId);
    expect(sdkMock.prompts[0]).toContain(pageInA);
  });


  // -------------------------------------------------------------------------
  // The layers below the routes enforce it on their own (a future caller cannot skip the route check)
  // -------------------------------------------------------------------------

  it('startRun itself refuses an unauthorized space: no message, no run row, no provider call', async () => {
    const conversation = await assistantStore.insertConversation({ userId: alice.id, title: 'direct', cursorAgentId: `agent-direct-${stamp}`, model: 'auto' });

    await expect(
      runs.startRun({ user: alice, conversation, message: 'hello', runMode: 'ask', currentPath: null, space: slugB, pageId: null, selection: { runtime: 'cursor', revision: 1, apiKey: 'placeholder' } }),
    ).rejects.toMatchObject({ status: 404 });

    expect(await assistantStore.listMessages(conversation.id)).toEqual([]);
    expect(runs.getActiveRunForConversation(conversation.id)).toBeNull();
    expect(sdkMock.send).not.toHaveBeenCalled();
    expect(buildAgentContextSpy).not.toHaveBeenCalled();
  });


  it('prepareAssistantWorkspace refuses an unauthorized space before it creates the workspace directory', async () => {
    const conversationId = `conv-direct-${stamp}`;
    const root = workspace.resolveConversationWorkspace(alice.id, conversationId);

    await expect(
      workspace.prepareAssistantWorkspace({ user: alice, conversationId, runMode: 'ask', currentPath: '/s/x', space: slugB, pageId: null }),
    ).rejects.toMatchObject({ status: 404 });

    expect(await exists(root)).toBe(false);
    expect(buildAgentContextSpy).not.toHaveBeenCalled();
  });


  it('buildAgentContext requires the user: a non-member is refused (404) before any page of the space is rendered; a member gets the rules', async () => {
    const nativeStorage = await import('../../storage.js');
    const listSpy = vi.spyOn(nativeStorage, 'listEntries');

    try {
      await expect(agentContext.buildAgentContext(alice, slugB, 'http://localhost')).rejects.toMatchObject({ status: 404 });
      expect(listSpy).not.toHaveBeenCalled();

      const built = await agentContext.buildAgentContext(bob, slugB, 'http://localhost');
      expect(listSpy).toHaveBeenCalledWith(slugB); // the spy does see a real read, so the "not called" above means something
      expect(built.blob).toContain(markerB);
      expect(built.pagesUsed).toBeGreaterThan(0);
    } finally {
      listSpy.mockRestore();
    }
  });


  // -------------------------------------------------------------------------
  // Page-level access on individual .agent pages
  // -------------------------------------------------------------------------

  it('an .agent page restricted by page-level access is skipped for users it is hidden from; the space\'s other rules still reach every member (by design)', async () => {
    const restricted = await addAgentRule(slugB, 'Restricted', `Board-only guidance. ${markerBRestricted}`);
    const entry = await storage.requireEntry(restricted.id);
    await pageAccess.setAccess(bob, entry, 'restricted', []);

    // The assistant is the one place non-admin members see .agent text (docs/FEATURES.md §10: rules are mixed into every run
    // of the space), so vic — a plain viewer of B, who cannot open any .agent page — still gets the general rules...
    const viewerCtx = await agentContext.buildAgentContext(vic, slugB, 'http://localhost');
    expect(viewerCtx.blob).toContain(markerB);
    // ...but not the page that page-level access hides from her.
    expect(viewerCtx.blob).not.toContain(markerBRestricted);

    // Its owner (and anyone granted) does get it.
    const ownerCtx = await agentContext.buildAgentContext(bob, slugB, 'http://localhost');
    expect(ownerCtx.blob).toContain(markerBRestricted);
    expect(ownerCtx.blob).toContain(markerB);

    // End to end through the route as the viewer: nothing of the restricted page reaches the provider or the workspace.
    const res = await postRun(vicHeaders, { space: slugB });
    expect(res.statusCode).toBe(202);
    await waitForRunDone((res.json() as { runId: string }).runId);
    expect(allPrompts()).toContain(markerB);
    expect(allPrompts()).not.toContain(markerBRestricted);
    expect(await treeContains(workspaceRoot, markerBRestricted)).toBe(false);
  });
}
