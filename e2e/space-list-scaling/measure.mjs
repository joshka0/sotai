import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { once } from 'node:events';

const [fixtureFile, output, ...roots] = process.argv.slice(2);

const fixture = JSON.parse(await fs.readFile(fixtureFile, 'utf8'));

const workers = [];

const results = [];

const exchanges = new Map();

function response(worker, type) {
  return new Promise((resolve, reject) => {
    const listener = message => {
      if (message.error || message.type === type) {
        worker.off('message', listener);
        message.error ? reject(new Error(message.error)) : resolve(message);
      }
    };

    worker.on('message', listener);
    worker.once('error', reject);
    worker.once('exit', code => reject(new Error(`benchmark worker exited before ${type}: ${code}`)));
  });
}

async function control(worker, type, fields = {}) {
  const reply = response(worker, type);
  worker.send({ type, ...fields });

  return reply;
}

try {
  for (const root of roots) {
    const worker = fork(new URL('./worker.mjs', import.meta.url), [root], { cwd: root, execArgv: process.execArgv, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    workers.push(worker);
    const ready = await response(worker, 'ready');
    const res = await fetch(`${ready.address}/__benchmark/ready`, { headers: { cookie: fixture.cookie } });
    assert.equal(res.status, 200, await res.text());
    exchanges.set(worker, { root, address: ready.address });
  }

  const rounds = Number(process.env.SPACE_LIST_ROUNDS ?? 1);

  for (let round = 0; round < rounds; round++) for (const worker of workers) {
    const { root, address } = exchanges.get(worker);
    const start = performance.now();
    const res = await fetch(`${address}/api/spaces`, { headers: { cookie: fixture.cookie } });
    const body = await res.json();
    const ms = performance.now() - start;
    assert.equal(res.status, 200);
    assert.equal(body.spaces.length, fixture.count);
    assert.equal(body.spaces.reduce((n, s) => n + s.pageCount, 0), fixture.pages);
    const record = { root, round, ms, spaces: body.spaces.length, pages: fixture.pages, load: os.loadavg() };
    results.push(record);
    console.log(JSON.stringify(record));
  }

  if (process.env.SPACE_LIST_PROFILE) {
    const worker = workers.at(-1);
    await control(worker, 'start');
    const { address } = exchanges.get(worker);
    const res = await fetch(`${address}/api/spaces`, { headers: { cookie: fixture.cookie } });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).spaces.length, fixture.count);
    await control(worker, 'stop', { path: path.resolve(process.env.SPACE_LIST_PROFILE) });
  }

  await fs.writeFile(output, JSON.stringify(results, null, 2));
} finally {
  await Promise.all(workers.map(async worker => {
    if (worker.exitCode !== null) return;
    const exited = once(worker, 'exit');
    worker.send({ type: 'close' });
    await exited;
  }));
}
