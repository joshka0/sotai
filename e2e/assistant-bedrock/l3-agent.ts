import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Gate, until } from './gate.ts';
import { field } from './http.ts';
import { answer, begin, delta, tool, toolTurn, stop, usage } from './eventstream.ts';
import { call, requireTool, typedPage } from './l3-tools.ts';

export function agentTools(g: Gate) {
  g.test('A06.agent-write', 'Agent writes a visible document and readback sees the committed body', async () => {
    const page = await g.createPage(g.admin, g.space, 'Agent editable', 'BEFORE_AGENT');
    const result = await call(g, 'sotai_update_page', { id: page, markdown: '# Agent editable\nAFTER_AGENT' }, 'agent', g.spaceAdmin);
    assert.equal(result.status, 'success');
    assert.match(field(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.member), 'markdown'), /AFTER_AGENT/);
  });

  for (const variant of ['viewer', 'private', 'revoked'])
    g.test(`A06.agent-${variant}`, 'Agent dispatch cannot bypass current write access', async () => {
      const actor =
        variant === 'revoked' ? await g.http.invite(g.admin, `revoked-agent-${randomUUID().slice(0, 8)}`) : variant === 'viewer' ? g.member : g.spaceAdmin;

      if (variant === 'revoked') await g.http.json(`/api/nodes/${g.space}/grants/user/${actor.id}`, 'PUT', { role: 'editor' }, g.admin);
      const page = variant === 'private' ? g.hiddenPage : await g.createPage(g.admin, g.space, 'Agent protected', 'PROTECTED_AGENT_BODY');
      const before = await g.http.json(`/api/pages/${page}`, 'GET', undefined, variant === 'private' ? g.owner : g.admin);

      if (variant === 'revoked') assert.equal((await g.http.json(`/api/pages/${page}/my-role`, 'GET', undefined, actor)).role, 'editor');
      const found = await requireTool(g, 'sotai_update_page', 'agent', actor);

      if (variant === 'revoked') {
        await g.http.json(`/api/nodes/${page}/restriction`, 'PUT', undefined, g.admin);
        assert.equal((await g.http.call(`/api/pages/${page}`, 'GET', undefined, actor)).status, 404);
      }

      g.sim.replies = [{ events: answer() }];
      g.sim.release(toolTurn(page, { id: page, markdown: 'FORBIDDEN_AGENT_WRITE' }, 'sotai_update_page'));
      assert.equal((await g.toolResult(found.round + 1))[0].status, 'error');
      await g.finish(found.run);
      assert.deepEqual(await g.http.json(`/api/pages/${page}`, 'GET', undefined, variant === 'private' ? g.owner : g.admin), before);
    });
  g.test('A17.agent-conflict', 'stale base etag refuses an Agent edit and preserves current content', async () => {
    const probe = await requireTool(g, 'sotai_save_base', 'agent', g.spaceAdmin);
    g.sim.release(answer());
    await g.finish(probe.run);
    const page = await typedPage(g, 'base');
    const before = await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin);

    const result = await call(
      g,
      'sotai_save_base',
      { space: g.space, id: page, etag: 'stale-before-human-edit', yaml: 'views:\n  - type: table\n    name: FORBIDDEN_CONFLICT\n' },
      'agent',
      g.spaceAdmin,
    );

    assert.equal(result.status, 'error');
    assert.match(JSON.stringify(result), /changed|conflict|etag/i);
    assert.deepEqual(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin), before);
  });

  for (const cancel of ['Stop', 'Off', 'removal'])
    g.test(`A23.${cancel}`, 'cancellation during a real blocked write prevents a late commit and later tools', async () => {
      const actor = await g.http.invite(g.admin, `blocked-agent-${cancel.toLowerCase()}-${randomUUID().slice(0, 6)}`);
      await g.http.json(`/api/nodes/${g.space}/grants/user/${actor.id}`, 'PUT', { role: 'editor' }, g.admin);
      const page = await g.createPage(g.admin, g.space, 'Blocked Agent edit', 'BEFORE_BLOCKED_AGENT');
      const found = await requireTool(g, 'sotai_update_page', 'agent', actor);
      const progress = g.subscribe(found.run);
      const before = await g.rows('SELECT * FROM page_content WHERE page_id=$1', [page]);
      await g.db.query('BEGIN');
      await g.db.query('LOCK TABLE page_content IN ACCESS EXCLUSIVE MODE');

      try {
        g.sim.release([
          begin(),
          ...tool(page, { id: page, markdown: 'FORBIDDEN_LATE_AGENT' }, 'sotai_update_page', 'blocked-write', 0),
          ...tool(page, { id: page, markdown: 'FORBIDDEN_NEXT_AGENT' }, 'sotai_update_page', 'next-write', 1),
          stop('tool_use'),
          usage(),
        ]);
        await until(async () => {
          await g.db.query('SELECT pg_stat_clear_snapshot()');

          return (
            (await g.rows("SELECT pid FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE '%page_content%' AND pid<>pg_backend_pid()")).length >
            0
          );
        }, 'write waits at database boundary');
        await until(() => progress.events.some((e) => e.type === 'status' && e.status === 'tool'), 'Agent tool-start status before cancellation');
        g.save(`A23-${cancel}-blocked.json`, {
          events: progress.events,
          waiting: await g.rows("SELECT pid FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE '%page_content%' AND pid<>pg_backend_pid()"),
        });

        if (cancel === 'Stop') await g.stop(found.run);
        else if (cancel === 'Off') await g.select('off');
        else assert.equal((await g.http.call(`/api/users/${actor.id}`, 'DELETE', {}, g.admin)).status, 204);

        if (cancel !== 'removal') await g.finish(found.run, 'stopped');
        else await until(async () => (await g.rows('SELECT id FROM ai_runs WHERE id=$1', [found.run.runId])).length === 0, 'removed run absent');
      } finally {
        await g.db.query('ROLLBACK');
      }

      // A second real read is a barrier behind the queued operation; the next turn must also complete.
      await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin);
      await g.select();
      g.sim.replies = [{ events: answer() }];
      await g.finish(await g.start());
      assert.deepEqual(await g.rows('SELECT * FROM page_content WHERE page_id=$1', [page]), before);
      assert.equal(g.sim.requests.length, found.round + 2, 'no post-cancel provider continuation');

      if (cancel === 'removal') assert.equal((await g.rows('SELECT id FROM ai_unanswered_questions WHERE user_id=$1', [actor.id])).length, 0);
    });
  g.test('L17.after-commit-error', 'provider failure preserves one committed write and never replays it', async () => {
    const page = await g.createPage(g.admin, g.space, 'Committed Agent edit', 'BEFORE_COMMIT');
    const found = await requireTool(g, 'sotai_update_page', 'agent', g.spaceAdmin);
    g.sim.replies = [{ status: 503, errorType: 'ServiceUnavailableException', events: [] }];
    g.sim.release(toolTurn(page, { id: page, markdown: 'COMMITTED_ONCE' }, 'sotai_update_page'));
    await g.finish(found.run, 'error', 'unavailable');
    assert.equal(g.sim.requests.length, found.round + 2);
    assert.match(field(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin), 'markdown'), /COMMITTED_ONCE/);
    const rows = await g.rows('SELECT rev,body FROM page_versions WHERE page_id=$1 ORDER BY rev', [page]);
    assert.equal(rows.filter((row) => String(row.body).includes('COMMITTED_ONCE')).length, 1);
    g.save('L17-committed-revisions.json', rows);
  });
  g.test('L17.duplicate-write-id', 'duplicate tool IDs fail before either write executes', async () => {
    const page = await g.createPage(g.admin, g.space, 'Duplicate protected', 'BEFORE_DUPLICATE');
    const found = await requireTool(g, 'sotai_update_page', 'agent', g.spaceAdmin);
    g.sim.release([
      begin(),
      ...tool(page, { id: page, markdown: 'ILLEGAL_ONE' }, 'sotai_update_page', 'duplicate', 0),
      ...tool(page, { id: page, markdown: 'ILLEGAL_TWO' }, 'sotai_update_page', 'duplicate', 1),
      stop('tool_use'),
      usage(),
    ]);
    await g.finish(found.run, 'error', 'protocol');
    assert.match(field(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin), 'markdown'), /BEFORE_DUPLICATE/);
  });
  g.test('A24.terminal', 'write blocks after terminal completion cannot commit or create another provider request', async () => {
    const page = await g.createPage(g.admin, g.space, 'Terminal protected', 'BEFORE_TERMINAL');
    const found = await requireTool(g, 'sotai_update_page', 'agent', g.spaceAdmin);
    g.sim.release([...answer('Completed before trailing tool.'), ...toolTurn(page, { id: page, markdown: 'FORBIDDEN_AFTER_TERMINAL' }, 'sotai_update_page')]);
    const sub = g.subscribe(found.run);
    await sub.done;
    assert.ok(sub.events.some((e) => ['complete', 'error'].includes(e.type)));
    assert.match(field(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin), 'markdown'), /BEFORE_TERMINAL/);
    assert.equal(g.sim.requests.length, found.round + 1);
  });
  g.test('R10.agent', 'Agent total deadline wins while provider text stays active', async () => {
    await g.stack.restart({ ASSISTANT_AGENT_TIMEOUT_MS: '800', ASSISTANT_IDLE_TIMEOUT_MS: '10000' });

    try {
      g.sim.replies = [{ events: [begin(), ...Array.from({ length: 30 }, () => delta('Active progress. '))], pauseMs: 100, hold: true }];
      const started = Date.now();
      await g.finish(await g.start({ runMode: 'agent' }, g.spaceAdmin), 'error', 'timeout');
      assert.ok(Date.now() - started < 8000);
      assert.equal(g.sim.requests.length, 1);
    } finally {
      await g.stack.restart();
    }
  });
}
