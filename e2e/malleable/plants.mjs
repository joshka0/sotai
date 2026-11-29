// Planted faults for the agent host browser gate (A1–A15 of /share/effect-folio/malleable/failure-list-m2.md).
//
// Each plant makes the product commit one failure the list names. A plant is a list of exact replacements in one
// product file: `from` must occur exactly once in the file at the moment of planting, or the runner refuses it.
// `expect` names where the gate must fail for the planted reason: the source text of an assertion inside the
// named test of malleable.browser.ts (its `nth` occurrence inside that test, from 1). With `helper`, a failure inside
// that gate helper also counts, because Playwright then reports the helper's line only. The runner finds its line and
// counts the plant as caught only when the failure's stack passes through that line. A15 plants are judged by the
// proof drivers' result files instead (`proof`).
//
// The faults were picked from the failure list, not from the gate's code.

export const plants = [
  {
    id: 'A1a', item: 'A1', file: 'web/src/app/fk/agentSurface/pageAgent.ts',
    does: 'The surface ignores the opt-in flag: window.sotaiAgent and the host exist with the flag off.',
    edits: [{
      from: "try { return localStorage.getItem('sotai:agent-surface') === '1'; } catch { return false; }",
      to: 'return true;',
    }],
    expect: [{ test: 'A1 ', text: "await expect.poll(() => page.evaluate(() => 'sotaiAgent' in window)).toBe(false);" }],
  },
  {
    id: 'A1b', item: 'A1', file: 'web/src/app/fk/root/program.tsx',
    does: 'The Cmd-Z listener is installed with the flag off, so the page loses Cmd-Z (preventDefault).',
    edits: [{ from: "  if (agentOn) document.addEventListener('keydown', onUndoKey);", to: "  document.addEventListener('keydown', onUndoKey);" }],
    expect: [{ test: 'A1 ', text: "await expect(page.locator('body')).toHaveAttribute('data-gate-key-prevented', 'false');" }],
  },
  {
    id: 'A2a', item: 'A2', file: 'web/src/app/fk/agentSurface/log.pure.ts',
    does: 'A tag a person may send is recorded as `person` even when the agent sent it.',
    edits: [{
      from: "viaAgent ? 'agent' : policy.personTags.has(tag) ? 'person' : 'system';",
      to: "policy.personTags.has(tag) ? 'person' : viaAgent ? 'agent' : 'system';",
    }],
    expect: [{ test: 'A2 ', text: 'entry.index > lastPerson' }],
  },
  {
    id: 'A2b', item: 'A2', file: 'web/src/app/fk/agentSurface/log.pure.ts',
    does: 'Every message not sent by the agent is recorded as `person`: the tree reply is not `system`.',
    edits: [{
      from: "viaAgent ? 'agent' : policy.personTags.has(tag) ? 'person' : 'system';",
      to: "viaAgent ? 'agent' : 'person';",
    }],
    expect: [{ test: 'A2 ', text: "entry.tag === 'GotTree' && entry.origin === 'system'" }],
  },
  {
    id: 'A3a', item: 'A3', file: 'web/src/app/fk/agentSurface/undo.pure.ts',
    does: 'Cmd-Z puts back the values after the step instead of before it: the expanded row stays open.',
    edits: [{ from: 'patch: copy(backwards ? entry.before : entry.after)', to: 'patch: copy(backwards ? entry.after : entry.before)' }],
    expect: [{ test: 'A3 ', text: "await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'false');", nth: 2 }],
  },
  {
    id: 'A3b', item: 'A3', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: 'Cmd-Shift-Z runs undo instead of redo: the row does not open again.',
    edits: [{ from: '(isRedo ? redo : undo)(host.undo, config.ui(model))', to: '(isRedo ? undo : undo)(host.undo, config.ui(model))' }],
    expect: [{ test: 'A3 ', text: "await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');", nth: 2 }],
  },
  {
    id: 'A4', item: 'A4', file: 'web/src/app/fk/root/program.tsx',
    does: 'The host takes Cmd-Z inside text fields (no exemption for input, textarea, contenteditable).',
    edits: [{
      from: "    if (target?.closest('input, textarea, select, [contenteditable=\"\"], [contenteditable=\"true\"]')) return;\n",
      to: '',
    }],
    expect: [
      { test: 'A4 ', text: 'await expect(rename).not.toHaveValue(renameValue);' },
      { test: 'A4 ', text: 'expect((await host(page)).undo).toEqual(renameUndo);' },
    ],
  },
  {
    id: 'A5', item: 'A5', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: 'Cmd-Z on a star (server barrier) pops the entry and says nothing.',
    edits: [{
      from: "case 'Barrier': return result(notify(next, { key: 'agentSurface.undo.barrier', values: { tag: outcome.entry.tag } }));",
      to: "case 'Barrier': return result(next);",
    }],
    expect: [{ test: 'A5 ', text: 'await expectPolite(page, english.agentSurface.undo.barrier);', helper: 'expectPolite' }],
  },
  {
    id: 'A6a', item: 'A6', file: 'web/src/app/fk/agentSurface/undo.pure.ts',
    does: 'Undo by origin walks past the person\'s step on the same field and puts back the value before the person (reverts the person\'s expansion).',
    edits: [{ from: '      if (entry.origin !== origin) break;\n', to: '' }],
    expect: [{ test: 'A6 ', text: "await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');", nth: 2 }],
  },
  {
    id: 'A6b', item: 'A6', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: '"Undo the agent\'s changes" takes the agent entries off the stack but never applies the restore: the agent\'s row stays open.',
    edits: [{ from: 'undone.patch ? config.restore(model, undone.patch) : null', to: 'null' }],
    expect: [{ test: 'A6 ', text: "await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'false');" }],
  },
  {
    id: 'A7a', item: 'A7', file: 'web/src/app/fk/agentSurface/tour.pure.ts',
    does: 'A plan step the surface refuses (a hidden data reply) is kept instead of refusing the plan, so the plan is shown.',
    edits: [{
      from: "    if (admission._tag === 'Refused') return { ok: false, at, refusal: admission.refusal, view: policy.surface.view(current) };\n",
      to: "    if (admission._tag === 'Refused') { steps.push({ tool: inputStep.tool, message: { _tag: inputStep.tool.split('.').pop() } as Msg, say: inputStep.say.trim(), type: null, effects: [] }); continue; }\n",
    }],
    expect: [{ test: 'A7 ', text: 'window.sotaiAgent?.proposeTour(input), refused)).ok).toBe(false);' }],
  },
  {
    id: 'A7b', item: 'A7', file: 'web/src/app/fk/agentSurface/tour.pure.ts',
    does: 'The tour advances on the agent\'s messages too.',
    edits: [{ from: "if (state.status !== 'running' || observed.origin !== 'person') return state;", to: "if (state.status !== 'running') return state;" }],
    expect: [{ test: 'A7 ', text: "expect((await host(page)).tour).toMatchObject({ at: 0, status: 'running' });" }],
  },
  {
    id: 'A7c', item: 'A7', file: 'web/src/app/fk/agentSurface/tour.pure.ts',
    does: 'A matching person click does not move the tour to the next step.',
    edits: [{ from: '  const at = state.at + 1;\n', to: '  const at = state.at;\n' }],
    expect: [{ test: 'A7 ', text: 'await expect.poll(async () => (await host(page)).tour?.at).toBe(1);' }],
  },
  {
    id: 'A7d', item: 'A7', file: 'web/src/app/fk/agentSurface/hostView.ts',
    does: 'An accepted tour is never drawn in the agent panel.',
    edits: [{ from: "const tour = host.tour && host.tour.status !== 'cancelled' ? host.tour : null;", to: 'const tour = null;' }],
    expect: [{ test: 'A7 ', text: "await expect(page.locator('[data-agent-panel=\"tour\"]')).toContainText('Expand Guides.');" }],
  },
  {
    id: 'A8a', item: 'A8', file: 'web/src/app/fk/agentSurface/pageAgent.ts',
    does: 'The secret fill reports success but never writes the token into the field.',
    edits: [{ from: '    field.value = (args as { value: string }).value;\n', to: '' }],
    expect: [{ test: 'A8 ', text: "await expect(page.locator('#sidebar-confluence-token')).toHaveValue(bait.token);" }],
  },
  {
    id: 'A8b', item: 'A8', file: 'web/src/app/fk/agentSurface/stage.pure.ts',
    does: 'The stage bar count leaves out the filled secret (says 4 fields, the agent filled 5).',
    edits: [{
      from: 'export const stagedCount = (stage: Stage): number => Object.keys(stage.after).length + stage.secrets.length;',
      to: 'export const stagedCount = (stage: Stage): number => Object.keys(stage.after).length;',
    }],
    expect: [{ test: 'A8 ', text: "await expect(page.locator('#sotai-agent-stage')).toContainText(english.agentSurface.stage.filled_other.replace('{{count}}', '5'));" }],
  },
  {
    id: 'A9a', item: 'A9', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: 'Revert drops the stage but does not put the form fields back.',
    edits: [{
      from: 'restore: reverted.restore, clearSecrets: reverted.clearSecrets, then: reverted.cleared,',
      to: 'restore: null, clearSecrets: reverted.clearSecrets, then: reverted.cleared,',
    }],
    expect: [{ test: 'A9 ', text: 'await expect(url).toHaveValue(before.url);' }],
  },
  {
    id: 'A9b', item: 'A9', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: 'Revert puts the fields back but leaves the agent\'s token in the token input.',
    edits: [{
      from: 'restore: reverted.restore, clearSecrets: reverted.clearSecrets, then: reverted.cleared,',
      to: 'restore: reverted.restore, clearSecrets: [], then: reverted.cleared,',
    }],
    expect: [{ test: 'A9 ', text: "await expect(page.locator('#sidebar-confluence-token')).toHaveValue('');" }],
  },
  {
    id: 'A10a', item: 'A10', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: 'Keep sets the notice but leaves the stage (and its bar) on screen.',
    edits: [{
      from: "host.stage ? notify({ ...host, stage: null }, { key: 'agentSurface.stage.accepted' }) : host;",
      to: "host.stage ? notify(host, { key: 'agentSurface.stage.accepted' }) : host;",
    }],
    expect: [{ test: 'A10 ', text: "await expect(page.locator('#sotai-agent-stage')).toHaveCount(0);" }],
  },
  {
    id: 'A10b', item: 'A10', file: 'web/src/app/fk/root/agentHost.ts',
    does: 'Keep removes the stage but also reverts the filled fields and empties the token.',
    edits: [{
      from: '  if (keep) return { model: withHost(model, acceptStage(host)) };',
      to: '  if (keep) return applyHost(model, { ...rejectStage(hostConfig(), host, sidebar), host: acceptStage(host) }, apply);',
    }],
    expect: [{ test: 'A10 ', text: "await expect(page.getByLabel(english.import.pageUrl, { exact: true })).toHaveValue(bait.pageUrl);" }],
  },
  {
    id: 'A11a', item: 'A11', file: 'web/src/app/fk/agentSurface/pageAgent.ts',
    does: 'The secret fill\'s tool result echoes the token value.',
    edits: [{
      from: '    return { ok: true, effects: [], view: viewNow() };\n',
      to: '    return { ok: true, effects: [], view: viewNow(), value: (args as { value: string }).value } as CallResult;\n',
    }],
    expect: [{ test: 'A11 ', text: 'expect(exposed).not.toContain(bait.token);' }],
  },
  {
    id: 'A11b', item: 'A11', file: 'web/src/app/sidebar/page/agentPolicy.ts',
    does: 'The read view of the import form carries the token input\'s value.',
    edits: [{
      from: "hasToken: model.dialog?._tag === 'ConfluenceImport' && model.dialog.hasToken }",
      to: "hasToken: model.dialog?._tag === 'ConfluenceImport' && model.dialog.hasToken, token: (document.getElementById(CONFLUENCE_TOKEN_INPUT) as HTMLInputElement | null)?.value ?? '' }",
    }],
    expect: [{ test: 'A11 ', text: 'expect(exposed).not.toContain(bait.token);' }],
  },
  {
    id: 'A11c', item: 'A11', file: 'web/src/app/sidebar/page/agentRecord.ts',
    does: 'The recording keeps the body of an import field message (page URL, e-mail), not only its tag.',
    edits: [{
      from: "case 'RestoredForm': case 'EditedConfluenceField': case 'PickedAuthKind':",
      to: "case 'RestoredForm': case 'PickedAuthKind':",
    }],
    expect: [{ test: 'A11 ', text: "if (entry.tag !== 'TypedConfluenceToken') expect(entry.kept, entry.tag).toBe(false);" }],
  },
  {
    id: 'A12a', item: 'A12', file: 'web/src/app/fk/root/agentCommands.ts',
    does: 'The live region is set only when its text differs: the same notice twice is announced once.',
    edits: [{
      from: "    target.textContent = '';\n    requestAnimationFrame(() => { target.textContent = text; });\n",
      to: '    if (target.textContent !== text) target.textContent = text;\n',
    }],
    expect: [{ test: 'A12 ', text: "await expect.poll(async () => z.array(z.string()).parse(await page.evaluate(() => window.__gateAnnouncements)).filter(text => text === english.agentSurface.undo.undone).length).toBeGreaterThan(first);" }],
  },
  {
    id: 'A12b', item: 'A12', file: 'web/src/app/fk/root/agentCommands.ts',
    does: 'The live region is assertive, not polite.',
    edits: [{ from: "region.setAttribute('aria-live', 'polite');", to: "region.setAttribute('aria-live', 'assertive');" }],
    expect: [{ test: 'A12 ', text: 'await undo(page); await expectPolite(page, english.agentSurface.undo.undone);', nth: 1, helper: 'expectPolite' }],
  },
  {
    id: 'A12c', item: 'A12', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: 'A notice does not move `noticeSeq`, so no notice is ever announced.',
    edits: [{ from: '({ ...host, notice, noticeSeq: host.noticeSeq + 1 })', to: '({ ...host, notice, noticeSeq: host.noticeSeq })' }],
    expect: [{ test: 'A12 ', text: 'await undo(page); await expectPolite(page, english.agentSurface.undo.undone);', nth: 1, helper: 'expectPolite' }],
  },
  {
    id: 'A13a', item: 'A13', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: 'A step into another space keeps the previous space\'s undo entries.',
    edits: [{ from: 'undo: changedScope ? emptyUndo() : observeStep(host.undo, {', to: 'undo: observeStep(host.undo, {' }],
    expect: [{ test: 'A13 ', text: 'await expect.poll(async () => (await host(page)).undo).toEqual({ done: [], undone: [] });' }],
  },
  {
    id: 'A13b', item: 'A13', file: 'web/src/app/fk/agentSurface/host.pure.ts',
    does: 'A step into another space keeps the staged form proposal.',
    edits: [{ from: 'stage: changedScope || !config.form ? null :', to: 'stage: !config.form ? null :' }],
    expect: [{ test: 'A13 ', text: 'await expect.poll(async () => (await host(page)).stage).toBeNull();' }],
  },
  {
    id: 'A14', item: 'A14', file: 'web/src/app/fk/root/agentHost.ts',
    does: 'The host outlives the session: it is kept while no sidebar is shown and adopted by the next session\'s sidebar.',
    edits: [
      { from: '  if (!sidebar) return model.agent ? { ...result, model: { ...model, agent: null } } : result;', to: '  if (!sidebar) return result;' },
      {
        from: '  return sidebar && agent && agent.generation === sidebar.context.generation && agent.lifetime === sidebar.context.lifetime\n    ? agent.host as SidebarHost : null;',
        to: '  return sidebar && agent ? agent.host as SidebarHost : null;',
      },
    ],
    expect: [
      { test: 'A14 ', text: 'expect(fresh.stage).toBeNull();' },
      { test: 'A14 ', text: "expect(fresh.messages.some(entry => entry.origin === 'agent'" },
    ],
  },
  {
    id: 'A15a', item: 'A15', file: 'web/src/app/sidebar/page/agentPolicy.ts',
    does: 'The access-token screen is no longer a person-only menu item: the agent may open a credential surface.',
    edits: [{ from: "  'user:signOut', 'user:tokens', 'user:assistantSettings',", to: "  'user:signOut', 'user:assistantSettings'," }],
    proof: { driver: 'surface', refusal: 'forbidden: a credential surface' },
  },
  {
    id: 'A15b', item: 'A15', file: 'web/src/app/fk/agentSurface/surface.pure.ts',
    does: 'An unexposed message name is refused as `invalid` after the name is known, not `hidden`.',
    edits: [{ from: "if (tag === null || !exposure) return refuse('hidden',", to: "if (tag === null || !exposure) return refuse('invalid'," }],
    proof: { driver: 'history', check: 'the agent cannot send the undo restore message' },
  },
  // Runs last: if caught, the agent starts a real import request (to an invented acme.example URL) that can leave
  // server state behind for later plants.
  {
    id: 'A8c', item: 'A8', file: 'web/src/app/sidebar/page/agentPolicy.ts',
    does: 'The agent may submit the import: SubmittedConfluenceImport is an exposed tool.',
    edits: [{
      from: '  PickedAuthKind: expose<\'PickedAuthKind\'>(',
      to: "  SubmittedConfluenceImport: expose<'SubmittedConfluenceImport'>(Message.SubmittedConfluenceImport, 'Start the import.', { offered: formOffered }),\n  PickedAuthKind: expose<'PickedAuthKind'>(",
    }],
    expect: [{ test: 'A8 ', text: "expect(refusal).toMatchObject({ ok: false, refusal: { code: 'hidden' } });" }],
  },
];
