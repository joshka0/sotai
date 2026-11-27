import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BedrockRuntimeClient, ConverseStreamCommand } from '@aws-sdk/client-bedrock-runtime';
import { checkEncoding, answer, toolTurn } from './eventstream.ts';
import { MODEL, Simulator } from './simulator.ts';

export async function selfCheck(sim: Simulator, folder: string) {
  await checkEncoding();
  const receipt = path.join(folder, 'isolation-self-check.jsonl');
  fs.writeFileSync(receipt, '');

  const child = spawnSync(
    process.execPath,
    [
      '--import',
      path.join(import.meta.dirname, 'isolate.mjs'),
      '--input-type=module',
      '-e',
      `
    import net from 'node:net';
    try { net.connect({host:'example.com',port:443}); process.exit(3); } catch {}
    try { await import('@cursor/sdk'); process.exit(4); } catch {}
    const {spawnSync}=await import('node:child_process');
    try { spawnSync('false'); process.exit(5); } catch {}
  `,
    ],
    { encoding: 'utf8', env: { PATH: process.env.PATH, BEDROCK_GATE_EGRESS_RECEIPT: receipt } },
  );

  assert.equal(child.status, 0, 'isolation probe');
  assert.deepEqual(
    fs
      .readFileSync(receipt, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line)),
    [{ kind: 'blocked-external-connection' }, { kind: 'cursor-module-load' }, { kind: 'blocked-child-process' }],
  );

  const client = new BedrockRuntimeClient({
    endpoint: sim.endpoint,
    region: 'eu-west-1',
    maxAttempts: 1,
    credentials: { accessKeyId: 'AKIDPROBEFIXTURE', secretAccessKey: 'invented-simulator-probe-only' },
  });

  try {
    for (const events of [answer(), toolTurn('invented-page')]) {
      sim.replies = [{ events, fragment: true }];

      const result = await client.send(
        new ConverseStreamCommand({ modelId: MODEL, messages: [{ role: 'user', content: [{ text: 'Neutral simulator protocol probe' }] }] }),
      );

      assert.ok(result.stream);
      const received = [];

      for await (const item of result.stream) received.push(item);
      assert.equal(received.length, events.length);
      assert.deepEqual(
        received.map((item) => Object.keys(item)[0]),
        events.map((item) => item.type),
      );
    }

    assert.equal(sim.errors.length, 0);
    assert.equal(sim.requests.length, 2);
    assert.ok(sim.requests.every((r) => r.signed));
    fs.writeFileSync(
      path.join(folder, 'simulator-self-check.json'),
      JSON.stringify(
        {
          sdk: '@aws-sdk/client-bedrock-runtime@3.1115.0',
          crcVector: 'cbf43926',
          independentDecoder: 'Smithy EventStreamCodec',
          signedRequests: 2,
          unicodeAndToolFrames: true,
          packetFragmentBytes: 7,
          externalEgressBlocked: true,
          cursorImportBlocked: true,
          childProcessBlocked: true,
        },
        null,
        2,
      ) + '\n',
    );
  } finally {
    client.destroy();
    sim.reset();
  }
}
