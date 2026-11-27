import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Gate, terminals, until } from './gate.ts';
import { MODEL, object } from './simulator.ts';
import { field } from './http.ts';
import { answer, begin, blockEnd, delta, tool, toolTurn, stop, usage } from './eventstream.ts';

export function persistence(g: Gate) {
  g.test('S01', 'disconnect/reconnect replays ordered events while job continues', async () => {
    g.sim.replies = [{ events: [begin(), delta('FIRST_DELTA')], hold: true }];
    const run = await g.start();
    const first = g.subscribe(run);
    await until(() => first.events.some((e) => e.type === 'delta'), 'first subscriber delta');
    const since = Math.max(...first.events.map((e) => e.seq ?? 0));
    first.abort.abort();
    await first.done.catch(() => undefined);
    const replay = g.subscribe(run, since);
    const duplicate = g.subscribe(run, since);
    g.sim.release([delta('SECOND_DELTA'), ...answer().slice(2)]);
    await Promise.all([replay.done, duplicate.done]);
    assert.deepEqual(replay.events, duplicate.events);
    assert.ok(replay.events.every((e) => e.type === 'ping' || Number(e.seq) > since));
    assert.equal(terminals(replay.events).length, 1);
    assert.equal(terminals(replay.events)[0].type, 'complete');
    assert.equal(g.sim.requests.length, 1);
    const rows = await g.rows('SELECT text,status FROM ai_runs WHERE id=$1', [run.runId]);
    assert.deepEqual(
      rows.map((r) => [r.text, r.status]),
      [['FIRST_DELTASECOND_DELTA', 'done']],
    );
  });
  g.test('S02.terminal', 'terminal history survives server restart without new inference', async () => {
    const run = await g.start();
    await g.finish(run);
    const count = g.sim.requests.length;
    await g.stack.restart();
    const sub = g.subscribe(run);
    await sub.done;
    assert.equal(terminals(sub.events).length, 1);
    assert.equal(terminals(sub.events)[0].type, 'complete');
    assert.equal(g.sim.requests.length, count);
  });
  g.test('S02.running', 'restart marks interrupted jobs error and never resumes inference', async () => {
    g.sim.replies = [{ events: [begin(), delta('RESTART_PARTIAL')], hold: true }];
    const run = await g.start();
    await until(() => g.sim.requests.length === 1, 'first request');
    await g.stack.restart();
    const sub = g.subscribe(run);
    await sub.done;
    assert.equal(terminals(sub.events).length, 1);
    assert.equal(terminals(sub.events)[0].type, 'error');
    assert.equal(g.sim.requests.length, 1);
    assert.equal((await g.rows('SELECT status FROM ai_runs WHERE id=$1', [run.runId]))[0].status, 'error');
  });
  g.test('S03', 'assistant-message persistence failure cannot emit completed success', async () => {
    await g.db.query(
      `CREATE FUNCTION bedrock_gate_message_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.role='assistant' THEN RAISE EXCEPTION 'gate durable message fault'; END IF; RETURN NEW; END $$; CREATE TRIGGER bedrock_gate_message_fault BEFORE INSERT ON ai_messages FOR EACH ROW EXECUTE FUNCTION bedrock_gate_message_fault()`,
    );

    try {
      const run = await g.start();
      await g.finish(run, 'error');
      assert.equal((await g.http.json('/api/assistant/runs/active', 'GET', undefined, g.member)).run, null);
    } finally {
      await g.db.query('DROP TRIGGER bedrock_gate_message_fault ON ai_messages; DROP FUNCTION bedrock_gate_message_fault()');
    }
  });
  g.test('S03.progress', 'failed progress update cannot leave a stuck active run or claim durable success', async () => {
    g.sim.replies = [{ events: [begin(), delta('PROGRESS_FAULT_PARTIAL')], hold: true }];
    await g.db.query(
      `CREATE SEQUENCE bedrock_gate_progress_attempts; CREATE FUNCTION bedrock_gate_progress_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.status='running' AND NEW.text LIKE '%PROGRESS_FAULT_PARTIAL%' THEN PERFORM nextval('bedrock_gate_progress_attempts'); RAISE EXCEPTION 'gate progress fault'; END IF; RETURN NEW; END $$; CREATE TRIGGER bedrock_gate_progress_fault BEFORE UPDATE ON ai_runs FOR EACH ROW EXECUTE FUNCTION bedrock_gate_progress_fault()`,
    );

    try {
      const run = await g.start();
      const sub = g.subscribe(run);
      await until(async () => (await g.rows('SELECT is_called FROM bedrock_gate_progress_attempts'))[0].is_called === true, 'real progress update fault');
      g.sim.release([blockEnd(), stop(), usage()]);
      await sub.done;
      assert.equal(terminals(sub.events).length, 1);
      assert.equal((await g.http.json('/api/assistant/runs/active', 'GET', undefined, g.member)).run, null);
      const terminal = terminals(sub.events)[0];
      assert.ok(['complete', 'error'].includes(terminal.type));
      const row = (await g.rows('SELECT status,message_id FROM ai_runs WHERE id=$1', [run.runId]))[0];
      assert.equal(row.status, terminal.type === 'complete' ? 'done' : 'error');

      if (terminal.type === 'complete')
        assert.equal((await g.rows('SELECT content FROM ai_messages WHERE id=$1', [row.message_id]))[0].content, 'PROGRESS_FAULT_PARTIAL');
    } finally {
      await g.db.query(
        'DROP TRIGGER bedrock_gate_progress_fault ON ai_runs; DROP FUNCTION bedrock_gate_progress_fault(); DROP SEQUENCE bedrock_gate_progress_attempts',
      );
    }
  });

  for (const cancelled of [false, true])
    g.test(`S04.${cancelled ? 'cancelled' : 'error'}`, 'partial text retains the correct run/message distinction', async () => {
      g.sim.replies = [{ events: [begin(), delta('PERSIST_PARTIAL')], hold: cancelled }];
      const run = await g.start();
      const sub = g.subscribe(run);
      await until(() => sub.events.some((e) => e.type === 'delta'), 'partial delta');

      if (cancelled) await g.stop(run);
      await g.finish(run, cancelled ? 'stopped' : 'error');
      const rows = await g.rows('SELECT * FROM ai_runs WHERE id=$1', [run.runId]);
      assert.match(z.string().parse(rows[0].text), /PERSIST_PARTIAL/);
      const messages = await g.rows("SELECT content FROM ai_messages WHERE conversation_id=$1 AND role='assistant'", [run.conversationId]);
      assert.equal(messages.length, cancelled ? 1 : 0);

      if (cancelled) assert.match(z.string().parse(messages[0].content), /PERSIST_PARTIAL/);
    });
  g.test('S05', 'provider change creates a new conversation and retains the owned old transcript', async () => {
    const oldId = randomUUID();
    await g.db.query(
      `INSERT INTO ai_conversations(id,user_id,title,cursor_agent_id,model,runtime) VALUES($1,$2,'Old Cursor conversation','gate-old-cursor','auto','cursor')`,
      [oldId, g.member.id],
    );
    await g.db.query(`INSERT INTO ai_messages(id,conversation_id,role,content) VALUES($1,$2,'assistant','OLD_CURSOR_ANSWER_SENTINEL')`, [randomUUID(), oldId]);
    const run = await g.start({ startNew: false, conversationId: oldId });
    assert.notEqual(run.conversationId, oldId);
    await g.finish(run);
    assert.doesNotMatch(JSON.stringify(g.sim.requests), /OLD_CURSOR_ANSWER_SENTINEL|gate-old-cursor/);
    assert.match(JSON.stringify(await g.http.json(`/api/assistant/chat?conversationId=${oldId}`, 'GET', undefined, g.member)), /OLD_CURSOR_ANSWER_SENTINEL/);
  });
  g.test('S06', 'follow-up does not replay an old answer or page/tool result after revocation', async () => {
    const page = await g.createPage(g.admin, g.space, 'History revocation', 'OLD_TOOL_SECRET_SENTINEL');
    g.sim.replies = [{ events: toolTurn(page) }, { events: answer('OLD_ASSISTANT_SECRET_SENTINEL') }];
    const first = await g.start();
    await g.finish(first);
    await g.http.json(`/api/nodes/${page}/restriction`, 'PUT', undefined, g.admin);
    assert.equal((await g.http.call(`/api/pages/${page}`, 'GET', undefined, g.member)).status, 404);
    const start = g.sim.requests.length;
    const second = await g.start({ startNew: false, conversationId: first.conversationId, message: 'A fresh unrelated question.' });
    await g.finish(second);
    assert.doesNotMatch(JSON.stringify(g.sim.requests.slice(start)), /OLD_ASSISTANT_SECRET_SENTINEL|OLD_TOOL_SECRET_SENTINEL/);
    const history = await g.http.json(`/api/assistant/chat?conversationId=${first.conversationId}`, 'GET', undefined, g.member);
    assert.match(JSON.stringify(history), /OLD_ASSISTANT_SECRET_SENTINEL/);
  });
  g.test('S07', 'Bedrock provenance and exact model persist without a Cursor session surrogate', async () => {
    const selected = await g.need();
    const run = await g.start();
    await g.finish(run);
    const row = (await g.rows('SELECT * FROM ai_runs WHERE id=$1', [run.runId]))[0];
    assert.equal(row.runtime, 'bedrock');
    assert.equal(row.model_id, MODEL);
    assert.equal(row.region, 'eu-west-1');
    assert.equal(Number(row.config_revision), selected.revision);
    const conversation = (await g.rows('SELECT * FROM ai_conversations WHERE id=$1', [run.conversationId]))[0];
    assert.equal(conversation.runtime, 'bedrock');
    assert.equal(conversation.model, MODEL);
    assert.equal(conversation.cursor_agent_id, null);
    const settings = (await g.rows('SELECT model_id FROM user_assistant_settings WHERE user_id=$1', [g.member.id]))[0];

    if (settings) assert.equal(settings.model_id, 'auto');
  });
  g.test('S08', 'unavailable Bedrock settings report AWS readiness without Cursor key requirements', async () => {
    g.sim.replies = [{ status: 503, errorType: 'ServiceUnavailableException', events: [] }];
    await g.finish(await g.start(), 'error');
    const settings = await g.http.json('/api/assistant/settings', 'GET', undefined, g.member);
    assert.equal(settings.runtime, 'bedrock');
    assert.equal(settings.credentialReadiness, 'unavailable');
    assert.equal(settings.credentialSource, 'aws-default-chain');
    assert.ok(!('apiKeyConfigured' in settings));
    assert.ok(!('apiKeySource' in settings));
  });
  g.test('S09', 'status events carry no tool arguments or reasoning; step events carry them for signed-in runs', async () => {
    g.sim.replies = [
      {
        events: [
          begin(),
          delta('Before tool. '),
          blockEnd(),
          ...tool(g.page, { id: g.page }, 'sotai_read_page', 'ordered-status', 1),
          stop('tool_use'),
          usage(),
        ],
      },
      { events: answer('After tool.') },
    ];
    const sub = await g.finish(await g.start());
    const toolIndex = sub.events.findIndex((e) => e.type === 'status' && e.status === 'tool');
    assert.ok(toolIndex > sub.events.findIndex((e) => e.type === 'delta'), 'flush preceding text before tool status');
    assert.ok(toolIndex >= 0);
    const statuses = sub.events.filter((e) => e.type === 'status');
    assert.doesNotMatch(JSON.stringify(statuses), new RegExp(`${g.page}|VISIBLE_PAGE_SENTINEL|"id"`));
    assert.doesNotMatch(JSON.stringify(sub.events.filter((e) => e.type === 'delta')), new RegExp(`${g.page}|VISIBLE_PAGE_SENTINEL`));
    const steps = sub.events.filter((e) => e.type === 'step');
    assert.ok(steps.length >= 2, 'a signed-in run streams step events');
    assert.ok(sub.events.findIndex((e) => e.type === 'step') > sub.events.findIndex((e) => e.type === 'delta'), 'flush preceding text before the first step');
    const running = object(steps[0].step);
    const complete = object(steps.at(-1)!.step);
    assert.equal(running.kind, 'tool');
    assert.equal(running.name, 'sotai_read_page');
    assert.equal(running.status, 'running');
    assert.match(String(running.input), new RegExp(g.page));
    assert.equal(complete.id, running.id);
    assert.equal(complete.status, 'complete');
    assert.match(String(complete.output), /VISIBLE_PAGE_SENTINEL/);
  });
  g.test('S12', 'provider payload never enters public errors, durable error or server logs', async () => {
    g.sim.replies = [{ status: 403, errorType: 'AccessDeniedException', events: [] }];
    const run = await g.start();
    const sub = await g.finish(run, 'error', 'access_denied');
    const row = await g.rows('SELECT error FROM ai_runs WHERE id=$1', [run.runId]);
    const logs = fs.readFileSync(path.join(g.folder, 'server.txt'), 'utf8');
    assert.doesNotMatch(JSON.stringify({ events: sub.events, row, logs }), /PRIVATE_ERROR_SENTINEL|PRIVATE_HEADER|111122223333|\/home\/secret/);
  });
  g.test('S13', 'runtime sends no external telemetry or prompt metadata', async () => {
    await g.finish(await g.start({ message: 'PRIVATE_QUESTION_SENTINEL' }));
    assert.deepEqual(g.egress(), []);

    for (const request of g.sim.requests)
      assert.doesNotMatch(JSON.stringify(request.body.requestMetadata ?? {}), /PRIVATE_QUESTION_SENTINEL|VISIBLE_PAGE_SENTINEL/);
  });
  g.test('S14', 'runtime selection preserves retained keys, conversations and messages', async () => {
    const run = await g.start();
    await g.finish(run);
    const before = await g.rows('SELECT id,content FROM ai_messages WHERE conversation_id=$1 ORDER BY id', [run.conversationId]);
    await g.db.query(
      `INSERT INTO user_assistant_settings(user_id,cursor_key_enc) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET cursor_key_enc=EXCLUDED.cursor_key_enc`,
      [g.member.id, Buffer.from('retained-ciphertext-fixture')],
    );
    const keys = await g.rows("SELECT encode(cursor_key_enc,'hex') AS bytes FROM user_assistant_settings WHERE user_id=$1", [g.member.id]);
    await g.select('off');
    await g.select();
    assert.deepEqual(await g.rows('SELECT id,content FROM ai_messages WHERE conversation_id=$1 ORDER BY id', [run.conversationId]), before);
    assert.deepEqual(await g.rows("SELECT encode(cursor_key_enc,'hex') AS bytes FROM user_assistant_settings WHERE user_id=$1", [g.member.id]), keys);
  });
  g.test('S15', 'Bedrock Agent and an eligible public Ask explicitly refuse before provider work', async () => {
    const before = await g.rows('SELECT id FROM ai_conversations ORDER BY id');
    const agent = await g.http.call('/api/assistant/runs', 'POST', g.body({ runMode: 'agent' }), g.member);

    if (agent.status === 409) {
      assert.equal(object(agent.body).code, 'ASSISTANT_MODE_UNSUPPORTED');
      assert.deepEqual(await g.rows('SELECT id FROM ai_conversations ORDER BY id'), before);
      assert.equal(g.sim.requests.length, 0);
    } else {
      assert.equal(agent.status, 202);
      const run = { runId: field(agent.body, 'runId'), conversationId: field(agent.body, 'conversationId'), actor: g.member };
      g.runs.push(run);
      await g.finish(run);
    }

    await g.http.json(`/api/nodes/${g.space}/publication`, 'PUT', undefined, g.admin);
    await g.http.json(`/api/spaces/${g.space}/public-settings`, 'PUT', { subdomain: null, domain: null, allowDownload: false, allowAssistant: true }, g.admin);

    try {
      assert.equal((await g.http.call(`/api/public/spaces/${g.space}`)).status, 200, 'eligible public site positive control');
      const pub = await g.http.call(`/api/public/spaces/${g.space}/assistant/runs`, 'POST', { message: 'Neutral public question.' });

      if (pub.status === 409) assert.equal(object(pub.body).code, 'ASSISTANT_MODE_UNSUPPORTED');
      else {
        assert.equal(pub.status, 202);
        const runId = field(pub.body, 'runId');
        const guestToken = field(pub.body, 'guestToken');
        const events = await g.http.call(`/api/public/spaces/${g.space}/assistant/runs/${runId}/events?guestToken=${guestToken}`);
        assert.equal(events.status, 200);
        assert.match(events.text, /"type":"complete"/);
      }

      const afterModes = await g.rows('SELECT id FROM ai_conversations ORDER BY id');
      const requests = g.sim.requests.length;
      await g.select('off');
      assert.equal((await g.http.call(`/api/public/spaces/${g.space}/assistant/runs`, 'POST', { message: 'Off question.' })).status, 409);
      assert.deepEqual(await g.rows('SELECT id FROM ai_conversations ORDER BY id'), afterModes);
      assert.equal(g.sim.requests.length, requests);

      if (agent.status === 409 && pub.status === 409) {
        assert.deepEqual(afterModes, before);
        assert.equal(requests, 0);
      }
    } finally {
      await g.http.json(`/api/nodes/${g.space}/publication`, 'DELETE', undefined, g.admin);
    }
  });
  g.test('S16', 'Bedrock uses the shared English brand/prompt contract', async () => {
    await g.finish(await g.start());
    const system = JSON.stringify(g.sim.requests[0].body.system);
    const brand = field(await g.http.json('/api/theme'), 'name');
    assert.ok(system.includes(brand), 'prompt names the instance brand');
    assert.match(system, /page|content|data/);
    assert.match(system, /sotai_read_page|tool/);
    assert.doesNotMatch(system, /CURSOR_API_KEY|AWS_SECRET_ACCESS_KEY/);
  });
}
