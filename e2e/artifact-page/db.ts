// Database access of the lifecycle cases and the database plants. The gate reads and writes
// only its own disposable database (AP_DATABASE_URL), never a live one.
import pg from 'pg';

let pool: pg.Pool | undefined;

export function db(): pg.Pool {
  const url = process.env.AP_DATABASE_URL;

  if (!url) throw new Error('AP_DATABASE_URL must name the gate\'s disposable database (docs/adr/0045-html-artifacts-interface.md, "Local run")');

  return (pool ??= new pg.Pool({ connectionString: url, max: 6 }));
}

export async function rows<T = any>(sql: string, params: unknown[] = []): Promise<T[]> { return (await db().query(sql, params)).rows as T[]; }

export async function endDb() { await pool?.end(); pool = undefined; }
