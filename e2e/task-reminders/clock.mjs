import '../assistant-bedrock/isolate.mjs';
import fs from 'node:fs';
import timers from 'node:timers';
import { createRequire, syncBuiltinESMExports } from 'node:module';

const require = createRequire(import.meta.url);

const RealDate = Date;

let now = Number(process.env.TASK_GATE_NOW);

if (!Number.isFinite(now)) throw new Error('TASK_GATE_NOW must be epoch milliseconds');

function ClockDate(...args) {
  if (!new.target) return new RealDate(now).toString();

  return Reflect.construct(RealDate, args.length ? args : [now], new.target);
}

Object.setPrototypeOf(ClockDate, RealDate);

ClockDate.prototype = RealDate.prototype;

ClockDate.now = () => now;

globalThis.Date = ClockDate;

// SQL time must agree with JavaScript time, including defaults and claim updates.
// The gate never changes a query result or a product condition.
const pg = require('pg');

const query = pg.Client.prototype.query;

pg.Client.prototype.query = function (config, ...rest) {
  const freeze = (sql) => sql.replace(/\bnow\s*\(\s*\)|\bCURRENT_TIMESTAMP\b/gi, 'task_gate.now()');
  const text = typeof config === 'string' ? config : (config?.text ?? '');

  if (process.env.TASK_GATE_SQL_RECEIPT && /\btask_reminders\b/i.test(text))
    fs.appendFileSync(process.env.TASK_GATE_SQL_RECEIPT, JSON.stringify({ pid: process.pid, now, relation: 'task_reminders' }) + '\n');
  const next = typeof config === 'string' ? freeze(config) : config && typeof config.text === 'string' ? { ...config, text: freeze(config.text) } : config;

  return Reflect.apply(query, this, [next, ...rest]);
};

const intervals = new Map();

const realSetInterval = timers.setInterval;

const realClearInterval = timers.clearInterval;

function controlledInterval(callback, ms, ...args) {
  if (![30_000, 300_000].includes(ms)) return realSetInterval(callback, ms, ...args);

  const handle = {
    unref() {
      return this;
    },
    ref() {
      return this;
    },
    hasRef() {
      return false;
    },
  };

  intervals.set(handle, { ms, callback, args });

  return handle;
}

function clearInterval(handle) {
  if (!intervals.delete(handle)) realClearInterval(handle);
}

timers.setInterval = globalThis.setInterval = controlledInterval;

timers.clearInterval = globalThis.clearInterval = clearInterval;

syncBuiltinESMExports();

// A claim barrier pauses the actual claim query's returned promise after its
// transaction has committed. It never manufactures rows or query results.
let barrier;

const transactions = new WeakMap();

const pendingClaims = new WeakMap();

const originalQuery = pg.Client.prototype.query;

function held(current, value) {
  return new Promise((resolve) => {
    current.release = () => resolve(value);
    releases.set(current.name, current);
    process.send?.({ kind: 'barrier', name: current.name });
  });
}

pg.Client.prototype.query = function (config, ...rest) {
  const sql = typeof config === 'string' ? config : (config?.text ?? '');

  if (/^\s*BEGIN\b/i.test(sql)) transactions.set(this, true);
  const result = Reflect.apply(originalQuery, this, [config, ...rest]);

  if (barrier && /\bUPDATE\s+(?:"?public"?\.)?"?task_reminders"?(?=\s)/i.test(sql) && /\bclaim_id\b/i.test(sql) && /\bRETURNING\b/i.test(sql)) {
    const current = barrier;
    barrier = undefined;

    if (transactions.get(this)) {
      pendingClaims.set(this, current);

      return result;
    }

    return Promise.resolve(result).then((value) => held(current, value));
  }

  if (/^\s*(?:COMMIT|ROLLBACK)\b/i.test(sql)) {
    transactions.delete(this);
    const current = pendingClaims.get(this);
    pendingClaims.delete(this);

    if (current && /^\s*COMMIT\b/i.test(sql)) return Promise.resolve(result).then((value) => held(current, value));
  }

  return result;
};

const releases = new Map();

process.on('message', (message) => {
  if (message?.kind !== 'task-gate') return;
  void (async () => {
    const { id, op } = message;

    try {
      let value;

      if (op === 'clock') {
        now = message.now;
        value = now;
      } else if (op === 'inventory') value = [...intervals.values()].map(({ ms }) => ms);
      else if (op === 'tick') {
        const jobs = [...intervals.values()].filter((job) => job.ms === message.ms);
        value = jobs.length;
        await Promise.all(jobs.map((job) => job.callback(...job.args)));
      } else if (op === 'hold-claim') {
        barrier = { name: message.name };
        value = true;
      } else if (op === 'release-claim') {
        releases.get(message.name)?.release();
        releases.delete(message.name);
        value = true;
      } else if (op === 'probe') {
        const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
        await client.connect();

        try {
          await client.query('CREATE TABLE IF NOT EXISTS task_gate.default_probe(created_at timestamptz DEFAULT now())');
          const inserted = await client.query('INSERT INTO task_gate.default_probe DEFAULT VALUES RETURNING created_at');
          value = {
            date: new Date().toISOString(),
            sql: (await client.query('SELECT now() AS now')).rows[0].now.toISOString(),
            default: inserted.rows[0].created_at.toISOString(),
          };
        } finally {
          await client.end();
        }
      } else throw new Error(`Unknown task gate operation ${op}`);
      process.send?.({ kind: 'task-gate-reply', id, value });
    } catch (error) {
      process.send?.({ kind: 'task-gate-reply', id: message.id, error: String(error) });
    }
  })();
});

if (process.env.TASK_GATE_CLOCK_RECEIPT) fs.appendFileSync(process.env.TASK_GATE_CLOCK_RECEIPT, JSON.stringify({ pid: process.pid, now }) + '\n');
