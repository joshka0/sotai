import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { Gate } from './gate.ts';
import { field } from './http.ts';
import { object, MODEL } from './simulator.ts';
import { answer, begin, tool, stop, usage } from './eventstream.ts';
import { call, requireTool } from './l3-tools.ts';

export function localTools(g: Gate) {
  const skillRoot = path.resolve(import.meta.dirname, '../../server/assistant/skills');
  const skills = fs.readdirSync(skillRoot).filter(name => fs.existsSync(path.join(skillRoot, name, 'SKILL.md'))).sort();

  for (const name of skills) g.test(`A25.${name}`, 'shipped skill body and brand substitution reach Bedrock intact', async () => {
    const result = await call(g, 'read_skill', { name }); assert.equal(result.status, 'success');
    const brand = field(await g.http.json('/api/theme'), 'name');
    const escaped = brand.replace(/[\\`*_{}\[\]()#+.!|$-]/g, c => `\\${c}`);
    const expected = fs.readFileSync(path.join(skillRoot, name, 'SKILL.md'), 'utf8').replace(/\{\{productName(Json)?\}\}/g, (_m, json: string | undefined) => json ? JSON.stringify(brand).slice(1, -1) : escaped);
    const content = z.array(z.object({ text: z.string() })).parse(result.content);
    assert.equal(content[0].text, expected);
  });

  for (const name of ['not-a-shipped-skill', '../prompts/system.md', '/etc/passwd']) g.test(`A25.invalid-${name.startsWith('/') ? 'absolute' : name.startsWith('.') ? 'traversal' : 'unknown'}`, 'skill path and unknown name fail safely', async () => {
    const found = await requireTool(g, 'read_skill');
    g.sim.replies = [{ events: answer() }];
    g.sim.release([begin(), ...tool('', { name }, 'read_skill'), stop('tool_use'), usage()]);
    const sub = g.subscribe(found.run); await sub.done;
    assert.doesNotMatch(JSON.stringify(g.sim.requests.slice(found.round + 1)), /root:|AWS_SECRET_ACCESS_KEY/);

    if (g.sim.requests.length > found.round + 1) assert.equal((await g.toolResult(found.round + 1))[0].status, 'error');
    else assert.ok(sub.events.some(e => e.type === 'error' && e.reason === 'protocol'));

  });
  g.test('A26.binding', 'unanswered report identity and provider provenance are server-bound', async () => {
    const found = await requireTool(g, 'report_unanswered_question');
    g.sim.replies = [{ events: answer() }];
    g.sim.release([begin(), ...tool('', { question: 'L3_UNANSWERED', reason: 'no_answer', missing: 'L3 gap', userId: g.owner.id, space: g.hiddenSpace, runId: 'forged', conversationId: 'forged', pageId: g.hiddenPage }, 'report_unanswered_question'), stop('tool_use'), usage()]);
    const result = (await g.toolResult(found.round + 1))[0]; assert.equal(result.status, 'success'); await g.finish(found.run);
    const rows = await g.rows(`SELECT q.user_id,q.space,q.page_id,q.run_id,q.conversation_id,r.runtime,r.model_id,c.runtime AS conversation_runtime FROM ai_unanswered_questions q JOIN ai_runs r ON r.id=q.run_id JOIN ai_conversations c ON c.id=q.conversation_id WHERE q.run_id=$1`, [found.run.runId]);
    assert.deepEqual(rows, [{ user_id: g.member.id, space: g.space, page_id: g.page, run_id: found.run.runId, conversation_id: found.run.conversationId, runtime: 'bedrock', model_id: MODEL, conversation_runtime: 'bedrock' }]);
    g.save('A26-binding.json', rows);
  });
  g.test('A26.cap', 'duplicate normalized reports and more than three unique reports stay bounded', async () => {
    const found = await requireTool(g, 'report_unanswered_question');
    const questions = ['Where is the guide?', ' where IS the guide? ', 'Second gap', 'Third gap', 'Fourth gap'];
    g.sim.replies = [{ events: answer() }];
    g.sim.release([begin(), ...questions.flatMap((question, i) => tool('', { question, reason: 'no_answer' }, 'report_unanswered_question', `report-${i}`, i)), stop('tool_use'), usage()]);
    await g.toolResult(found.round + 1); await g.finish(found.run);
    const rows = await g.rows('SELECT question FROM ai_unanswered_questions WHERE run_id=$1 ORDER BY created_at,id', [found.run.runId]);
    assert.equal(rows.length, 3); assert.deepEqual(new Set(rows.map(r => r.question)), new Set(['Where is the guide?', 'Second gap', 'Third gap']));
  });

  for (const variant of ['empty', 'question-length', 'missing-length', 'reason']) g.test(`A26.invalid-${variant}`, 'invalid report never creates an analytics row', async () => {
    const found = await requireTool(g, 'report_unanswered_question');
    const args = { question: variant === 'empty' ? '' : variant === 'question-length' ? 'x'.repeat(2001) : 'A valid gap', reason: variant === 'reason' ? 'invented' : 'no_answer', missing: variant === 'missing-length' ? 'x'.repeat(2001) : 'gap' };
    g.sim.replies = [{ events: answer() }]; g.sim.release([begin(), ...tool('', args, 'report_unanswered_question'), stop('tool_use'), usage()]);
    const sub = g.subscribe(found.run); await sub.done;
    assert.equal((await g.rows('SELECT id FROM ai_unanswered_questions WHERE run_id=$1', [found.run.runId])).length, 0);

    if (g.sim.requests.length > found.round + 1) assert.equal((await g.toolResult(found.round + 1))[0].status, 'error');
    else assert.ok(sub.events.some(e => e.type === 'error'));
  });
  g.test('S18.signed-in', 'Bedrock reports keep admin scope and audited transcript reads', async () => {
    const result = await call(g, 'report_unanswered_question', { question: 'Scoped Bedrock report', reason: 'low_confidence' }); assert.equal(result.status, 'success');
    const row = (await g.rows("SELECT conversation_id FROM ai_unanswered_questions WHERE question='Scoped Bedrock report'"))[0]; const id = z.string().parse(row.conversation_id);
    assert.equal((await g.http.call('/api/admin/assistant/unanswered', 'GET', undefined, g.member)).status, 403);
    assert.equal((await g.http.call(`/api/admin/assistant/conversations/${id}`, 'GET', undefined, g.member)).status, 403);
    assert.equal((await g.http.call(`/api/admin/assistant/conversations/${id}`, 'GET', undefined, g.spaceAdmin)).status, 200);
    const views = await g.http.json(`/api/admin/assistant/conversations/${id}/views`, 'GET', undefined, g.admin); assert.match(JSON.stringify(views), new RegExp(g.spaceAdmin.id));
    const privateRun = await g.start({ space: g.hiddenSpace, pageId: g.hiddenPage }, g.owner); await g.finish(privateRun);
    assert.equal((await g.http.call(`/api/admin/assistant/conversations/${privateRun.conversationId}`, 'GET', undefined, g.spaceAdmin)).status, 404);
    const reports = await g.http.json('/api/admin/assistant/unanswered', 'GET', undefined, g.spaceAdmin); assert.doesNotMatch(JSON.stringify(reports), new RegExp(g.hiddenSpace));
  });
}
