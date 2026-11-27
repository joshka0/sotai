import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import * as kernel from '../authz/kernel.js';
import type * as T from '../authz/types.js';
import type { Data, Id, Node } from './store.js';

/** Reads the kernel data, replaying only the log records after `from` when it is given. */
export async function read(client: PoolClient, from?: Data): Promise<Data> {
    const revision = Number((await client.query<{ revision: string }>('SELECT revision FROM authorization_revision')).rows[0]?.revision ?? 0);
    const log = await client.query<{ sequence: string; record: T.State | Omit<Extract<T.State, { $: 'Event' }>, 'before'> }>('SELECT sequence, record FROM authorization_log WHERE sequence > $1 ORDER BY sequence', [from?.sequence ?? 0]);

    if (!from && log.rows.length === 0) {
      const bootstrap = randomUUID();
      const genesis: T.State = { $: 'Genesis', admin: 1, directory: [], seed: [] };
      await client.query('INSERT INTO authorization_log(record) VALUES ($1)', [JSON.stringify(genesis)]);
      await client.query("INSERT INTO authorization_ids(kind,id,nat,metadata) VALUES ('user',$1,1,$2), ('group','everyone',0,'{}'), ('node','instance',0,'{}')", [bootstrap, JSON.stringify({ bootstrap: true })]);
      await client.query("INSERT INTO authorization_nodes(id,parent,type,path,name) VALUES ('instance',NULL,'instance','','Instance')");
      log.rows.push({ sequence: '0', record: genesis });
    }

    let state: T.State | undefined = from?.state;
    let sequence = from?.sequence ?? 0;

    for (const { sequence: at, record } of log.rows) {
      sequence = Math.max(sequence, Number(at));

      if (record.$ === 'Genesis') {
        if (state) throw new Error('duplicate authorization genesis');
        state = record;
      } else {
        if (!state) throw new Error('authorization event before genesis');
        const outcome = kernel.apply(state, record.actor, record.command, record.now);

        if (outcome.$ === 'Rejected') throw new Error(`invalid authorization log: ${outcome.reason.$}`);
        state = outcome.state;
      }
    }

    const ids = await client.query<Id>('SELECT kind,id,nat::float8 AS nat,metadata FROM authorization_ids');
    const nodes = await client.query<Node>('SELECT * FROM authorization_nodes');

    return { state: state!, ids: ids.rows, nodes: nodes.rows, revision, sequence };
}

export async function load(pool: Pool, from?: Data): Promise<Data> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const data = await read(client, from);
    await client.query('COMMIT');

    return data;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
