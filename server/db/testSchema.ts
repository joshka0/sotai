/**
 * Per-test-run PostgreSQL isolation (DEV-PLAN round 4 tests: "a separate
 * schema ... per run, cleaned up afterwards"). Call `setUpTestSchema()` from a test
 * file's own `beforeAll`, and the returned teardown from `afterAll`.
 *
 * Works because server/db/pool.ts's getPool() is lazy — it only reads
 * process.env.DB_SCHEMA the first time a query actually runs, not at
 * import time — so setting the env var here, before any test body has made
 * a real query, is enough to redirect that whole test file's pool at an
 * isolated schema. Migrations use a separate pool bound to that schema:
 * a hook that times out can keep running while the next suite starts.
 * Vitest gives each test file its own module registry, so
 * the pool singleton (and this env var) never leaks across files.
 */
import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import { loadEnv } from '../env.js';
import { runMigrations } from '../../db/migrate.js';

export async function setUpTestSchema(): Promise<() => Promise<void>> {
  loadEnv();
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) throw new Error('DATABASE_URL is not set — PG integration tests need a real local PostgreSQL (see .env)');

  const schema = `test_${randomBytes(6).toString('hex')}`;
  const admin = new Pool({ connectionString });
  // Extensions belong to the database. A failed test schema must not own them.
  await admin.query('CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA public');
  await admin.query('CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public');
  await admin.query('CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public');
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.end();

  process.env.DB_SCHEMA = schema;
  const migrationPool = new Pool({ connectionString, options: `-c search_path=${schema},public` });

  try {
    await runMigrations(migrationPool);
  } finally {
    await migrationPool.end();
  }

  return async () => {
    const { closePool } = await import('./pool.js');
    await closePool();
    delete process.env.DB_SCHEMA;

    const cleanup = new Pool({ connectionString });
    await cleanup.query(`DROP SCHEMA "${schema}" CASCADE`);
    await cleanup.end();
  };
}

/**
 * Remove rows created by a test. The isolated schema owns content and authorization rows. The content rows are
 * locked first, in the lock order of every writer (ADR 0025 R5): an index run still going for one of its pages then
 * finishes or stops before the cascade, never deadlocks with it.
 */
export async function deleteTestSpace(slug: string): Promise<void> {
  const { withTransaction } = await import('./pool.js');
  await withTransaction(async (db) => {
    await db.query('SELECT 1 FROM page_content WHERE space_slug = $1 ORDER BY page_id FOR UPDATE', [slug]);
    await db.query('DELETE FROM spaces WHERE slug = $1', [slug]);
  });
}
