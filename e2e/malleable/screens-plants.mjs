// J13 faults are selected after the browser checks were written from the failure list and screen policies.
// Every plant needs a green baseline before it can establish detection.
export const plants = [
  {
    id: 'J13a', item: 'J13a', file: 'web/src/app/header/native/update.ts',
    does: 'The header restore ignores iconOpen, so Cmd-Z leaves the agent-opened picker visible.',
    edits: [{
      from: 'icon: { ...model.icon, open: patch.iconOpen ?? model.icon.open, query: patch.iconQuery ?? model.icon.query },',
      to: 'icon: { ...model.icon, open: model.icon.open, query: patch.iconQuery ?? model.icon.query },',
    }],
    expect: [{ test: 'J13a ', text: 'await expect(picker(page)).toHaveCount(0);', nth: 1 }],
  },
  {
    id: 'J13b', item: 'J13b', file: 'web/src/app/settings/page/agentSettings.ts',
    does: 'Site-field edits are not classified as form fills, so the edited value is never staged.',
    edits: [{ from: "fieldTags: new Set(['EditedSite', 'EditedFile', 'ChoseLanguage']), secrets: {},", to: "fieldTags: new Set(['EditedFile', 'ChoseLanguage']), secrets: {}," }],
    expect: [{ test: 'J13b ', text: "await expect(page.locator('#sotai-agent-stage')).toBeVisible();" }],
  },
  {
    id: 'J13c', item: 'J13c', file: 'web/src/app/fk/agentSurface/screens.pure.ts',
    does: 'Cmd-Z chooses the oldest screen entry, so it takes the sidebar before the newer settings save barrier.',
    edits: [{ from: "(redo ? order.undone : order.done).at(-1)?.screen ?? null;", to: "(redo ? order.undone : order.done).at(0)?.screen ?? null;" }],
    expect: [{ test: 'J13c ', text: 'await expect.poll(() => settingsBarrierCount(page)).toBe(0);' }],
  },
  {
    id: 'J13d', item: 'J13d', file: 'web/src/app/fk/root/agentHost.ts',
    does: 'Undo by origin skips a screen with a staged proposal but no UI undo entry, so its agent field remains.',
    edits: [{
      from: "const withAgentSteps = SCREENS.filter(key => { const host = hostOf(root, key); return host && (host.stage || host.undo.done.some(entry => entry.origin === 'agent')); });",
      to: "const withAgentSteps = SCREENS.filter(key => { const host = hostOf(root, key); return host && host.undo.done.some(entry => entry.origin === 'agent'); });",
    }],
    expect: [{ test: 'J13d ', text: 'await expect.soft(tagline(page)).toHaveValue(beforeTagline);' }],
  },
  {
    id: 'J13e', item: 'J13e', file: 'web/src/app/fk/agentSurface/pageAgent.ts',
    does: 'The opt-in check always succeeds, so the header and settings surface also exists with the flag off.',
    edits: [{ from: "try { return localStorage.getItem('sotai:agent-surface') === '1'; } catch { return false; }", to: 'return true;' }],
    expect: [{ test: 'J13e ', text: "await expect.poll(() => page.evaluate(() => 'sotaiAgent' in window)).toBe(false);", nth: 1 }],
  },
];
