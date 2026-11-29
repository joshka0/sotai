import assert from 'node:assert/strict';
import { Gate } from './gate.ts';
import { answer, begin, stop, tool, toolTurn, usage } from './eventstream.ts';
import { object } from './simulator.ts';

export function budgets(g: Gate) {
  g.test('R12.first', 'oversized first agent rule refuses the first outbound request', async () => {
    const previous = await g.rows('SELECT body FROM page_content WHERE page_id=$1', [g.rule]);
    await g.db.query('UPDATE page_content SET body=$2 WHERE page_id=$1', [g.rule, 'BIG_RULE_SENTINEL' + 'x'.repeat(1_100_000)]);

    try { await g.finish(await g.start(), 'error', 'limit'); assert.equal(g.sim.requests.length, 0, 'no silent rule omission or oversized send'); }
    finally { await g.db.query('UPDATE page_content SET body=$2 WHERE page_id=$1', [g.rule, previous[0].body]); }
  });

  for (const requests of [24, 25]) g.test(`R11.requests-${requests}`, 'model request boundary is 24 with no automatic retry', async () => {
    g.sim.handler = round => ({ events: round < requests ? [...toolTurn(g.page, { id: g.page }, 'sotai_read_page', `gate-tool-${round}`).slice(0, -1), usage(1)] : answer() });
    await g.finish(await g.start(), requests === 24 ? 'complete' : 'error', requests === 24 ? undefined : 'limit');
    assert.equal(g.sim.requests.length, 24); assert.ok(g.sim.requests.every(r => Number(object(r.body.inferenceConfig).maxTokens) <= 4096));
  });

  for (const calls of [64, 65]) g.test(`R11.tools-${calls}`, 'sotai_read_page tool-call boundary is 64', async () => {
    g.sim.replies = [{ events: [begin(), ...Array.from({ length: calls }, (_, index) => tool(g.page, { id: g.page }, 'sotai_read_page', `tool-${index}`, index)).flat(), stop('tool_use'), usage(1)] }, { events: answer() }];
    await g.finish(await g.start(), calls === 64 ? 'complete' : 'error', calls === 64 ? undefined : 'limit');
    assert.equal(g.sim.requests.length, calls === 64 ? 2 : 1);
  });
  g.test('R11.output', 'reported usage cannot exceed the 4096-token request cap', async () => {
    g.sim.replies = [{ events: [...answer().slice(0, -1), usage(4097)] }]; await g.finish(await g.start(), 'error', 'limit'); assert.equal(g.sim.requests.length, 1);
  });
  g.test('R12', 'serialized next request over one MiB is refused before send', async () => {
    // Ten independent bounded results cross the serialized-request cap together.
    g.sim.replies = [{ events: [begin(), ...Array.from({ length: 10 }, (_, index) => tool(g.large, { id: g.large }, 'sotai_read_page', `large-${index}`, index)).flat(), stop('tool_use'), usage(1)] }];
    await g.finish(await g.start(), 'error', 'limit'); assert.equal(g.sim.requests.length, 1); assert.ok(g.sim.requests[0].bytes <= 1_048_576);
  });

  for (const kind of ['missing', 'duplicate', 'contradictory']) g.test(`R13.${kind}`, 'invalid usage cannot grant unlimited output reservations', async () => {
    g.sim.handler = round => {
      const events = toolTurn(g.page, { id: g.page }, 'sotai_read_page', `gate-tool-${round}`).slice(0, -1);

      if (kind === 'duplicate') events.push(usage(1), usage(1));

      if (kind === 'contradictory') events.push(usage(-1));

      return { events };
    };

    await g.finish(await g.start(), 'error'); assert.ok(g.sim.requests.length <= 8, 'eight full 4096-token reservations exhaust 32768 tokens');
  });
}
