// Disposable benchmark data: facts come from accepted kernel commands, never invented grants.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import pg from 'pg';
import { ulid } from 'ulidx';
import { runMigrations } from '../../db/migrate.js';
import * as K from '../../server/authz/kernel.js';
import { snapshot } from '../../server/authz/replay.js';
import { nextId } from '../../server/authz/allocation.js';
import type * as T from '../../server/authz/types.js';
import { createUser } from '../../server/auth/store.js';
import { createTestSession } from '../../server/auth/testSessions.js';
import { closePool } from '../../server/db/pool.js';

const count = Number(process.argv[2]);

const output = process.argv[3];

assert(Number.isSafeInteger(count) && count > 0 && output && process.env.DATABASE_URL);

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

await runMigrations(pool);

assert.equal((await pool.query('SELECT count(*) FROM spaces')).rows[0].count, '0', 'seed requires an empty disposable database');

assert.equal((await pool.query('SELECT count(*) FROM authorization_log')).rows[0].count, '0');

const user = await createUser({ email: 'scale-admin@example.com', name: 'Scale Admin', isAdmin: true });

let state: T.State = { $: 'Genesis', admin: 1, directory: [], seed: [] };

const spaces: { slug: string; name: string }[] = [];

const pages: { id: string; space: string; path: string; title: string }[] = [];

const nodes: { id: string; parent: string | null; type: string; space: string | null; path: string; name: string }[] = [
  { id: 'instance', parent: null, type: 'instance', space: null, path: '', name: 'Instance' },
];

const ids = [{ kind: 'user', id: user.id, nat: 1 }, { kind: 'group', id: 'everyone', nat: 0 }, { kind: 'node', id: 'instance', nat: 0 }];

function command(cmd: T.Command): number {
  const nat = nextId(snapshot(state));
  const out = K.apply(state, { $: 'Person', id: 1 }, cmd, 1);
  assert.equal(out.$, 'Accepted', JSON.stringify(out.$ === 'Rejected' ? out.reason : null));

  if (out.$ !== 'Accepted') throw new Error('seed command refused');
  state = out.state;

  return nat;
}

for (let i = 0; i < count; i++) {
  const slug = `scale-${String(i).padStart(4, '0')}`;
  const name = `Scale ${String(i).padStart(4, '0')}`;
  const spaceNat = command({ $: 'CreateSpace' });
  spaces.push({ slug, name });
  ids.push({ kind: 'node', id: slug, nat: spaceNat });
  nodes.push({ id: slug, parent: 'instance', type: 'space', space: slug, path: '', name });
  const pageCount = i < Math.floor(count * 745 / 1024) ? 2 : 1;

  for (let j = 0; j < pageCount; j++) {
    const id = ulid(), path = j === 0 ? 'index.md' : 'detail.md', title = `Page ${j}`;
    ids.push({ kind: 'node', id, nat: command({ $: 'CreatePage', parent: spaceNat }) });
    pages.push({ id, space: slug, path, title });
    nodes.push({ id, parent: slug, type: 'page', space: slug, path, name: title });
  }

  if ((i + 1) % 128 === 0) console.log(`seeded ${i + 1} space facts`);
}

const facts = snapshot(state);

const genesis: T.State = { $: 'Genesis', admin: 1, directory: [], seed: facts.filter(f => !(f.object === 1 && ['Admin', 'KnownUser', 'Active'].includes(f.relation.$))) };

assert.deepEqual(new Set(snapshot(genesis).map(f => JSON.stringify(f))), new Set(facts.map(f => JSON.stringify(f))));

const db = await pool.connect();

try {
  await db.query('BEGIN');
  await db.query('INSERT INTO authorization_log(record) VALUES($1)', [JSON.stringify(genesis)]);
  await db.query(`INSERT INTO authorization_ids(kind,id,nat) SELECT kind,id,nat FROM jsonb_to_recordset($1) AS r(kind text,id text,nat bigint)`, [JSON.stringify(ids)]);
  await db.query(`INSERT INTO authorization_nodes(id,parent,type,space,path,name) SELECT id,parent,type,space,path,name FROM jsonb_to_recordset($1) AS r(id text,parent text,type text,space text,path text,name text)`, [JSON.stringify(nodes)]);
  await db.query(`INSERT INTO spaces(slug,name,created_by) SELECT slug,name,$2 FROM jsonb_to_recordset($1) AS r(slug text,name text)`, [JSON.stringify(spaces), user.id]);
  await db.query(`INSERT INTO pages_index(id,space_slug,path,kind,title,is_index) SELECT id,space,path,'doc',title,path='index.md' FROM jsonb_to_recordset($1) AS r(id text,space text,path text,title text)`, [JSON.stringify(pages)]);
  await db.query(`INSERT INTO page_content(page_id,space_slug,path,body,rev,indexed_rev) SELECT id,space_slug,path,'# '||title,1,1 FROM pages_index`);
  await db.query('UPDATE authorization_revision SET revision=revision+1');
  await db.query('COMMIT');
} catch (error) { await db.query('ROLLBACK'); throw error; } finally { db.release(); }

const session = await createTestSession(user.id);

await fs.writeFile(output, JSON.stringify({ count, pages: pages.length, cookie: session.cookie, user: user.id }), { mode: 0o600 });

console.log(JSON.stringify({ count, pages: pages.length, facts: facts.length }));

await closePool();

await pool.end();
