import assert from 'node:assert/strict';
import { Client } from 'pg';
import { z } from 'zod';
import { sha, save } from './evidence.ts';

export const personal = {
  access_requests: 'requester_user_id',
  accounts: 'user_id',
  ai_conversation_surveys: 'user_id',
  ai_conversations: 'user_id',
  ai_message_feedback: 'user_id',
  ai_runs: 'user_id',
  ai_unanswered_questions: 'user_id',
  asset_upload_sessions: 'user_id',
  confluence_credentials: 'user_id',
  git_credentials: 'user_id',
  invites: 'created_by',
  notifications: 'user_id',
  oauth_access_tokens: 'user_id',
  oauth_clients: 'user_id',
  oauth_consents: 'user_id',
  oauth_refresh_tokens: 'user_id',
  page_access_grants: 'user_id',
  saved_searches: 'user_id',
  sessions: 'user_id',
  share_links: 'created_by',
  space_members: 'user_id',
  stars: 'user_id',
  user_assistant_settings: 'user_id',
};

export const retained: Record<string, string | string[]> = {
  access_requests: 'decided_by_user_id',
  assets: 'created_by',
  audit_log: 'actor_id',
  import_jobs: 'user_id',
  instance_assistant_settings: 'updated_by',
  notifications: 'assigned_by',
  page_access: 'owner_id',
  page_change_history: 'actor_id',
  page_comment_threads: ['created_by', 'resolved_by'],
  page_comments: 'author_id',
  space_assistant_settings: 'updated_by',
  spaces: 'created_by',
  trash_items: 'deleted_by',
};

export const columnsOf = (columns: string | string[]) => [columns].flat();

export interface Identity {
  id: string;
  email: string;
  messageIds: string[];
  clientIds: string[];
  uploadIds: string[];
}

export const quoted = (name: string) => {
  assert.match(name, /^[a-z_][a-z0-9_]*$/);

  return `"${name}"`;
};

export class Database {
  readonly client: Client;
  constructor(
    url: string,
    readonly folder: string,
  ) {
    this.client = new Client({ connectionString: url });
  }
  async open() {
    await this.client.connect();
  }
  async close() {
    await this.client.end();
  }
  async rows(sql: string, values: unknown[] = []) {
    return z.array(z.record(z.string(), z.unknown())).parse((await this.client.query(sql, values)).rows);
  }
  async insert(table: string, values: Record<string, unknown>) {
    const keys = Object.keys(values);

    const rows = await this.rows(
      `INSERT INTO ${quoted(table)} (${keys.map(quoted)}) VALUES (${keys.map((_, i) => `$${i + 1}`)}) RETURNING *`,
      Object.values(values),
    );

    assert.equal(rows.length, 1);

    return rows[0];
  }
  async inventory() {
    const actual = await this.rows(
      `SELECT c.conrelid::regclass::text AS table_name,a.attname AS column_name FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey) WHERE c.contype='f' AND c.confrelid='users'::regclass ORDER BY 1,2`,
    );

    const expected = [
      ...Object.entries(personal).map(([table_name, column_name]) => ({ table_name, column_name })),
      ...Object.entries(retained).flatMap(([table_name, columns]) => columnsOf(columns).map((column_name) => ({ table_name, column_name }))),
    ].sort((a, b) => `${a.table_name}.${a.column_name}`.localeCompare(`${b.table_name}.${b.column_name}`));

    save(
      this.folder,
      'unique-constraints.json',
      await this.rows(`SELECT indexrelid::regclass::text AS name,pg_get_indexdef(indexrelid) AS definition FROM pg_index WHERE indisunique ORDER BY 1`),
    );
    save(this.folder, 'foreign-keys.json', actual);
    assert.deepEqual(
      actual.sort((a, b) => `${a.table_name}.${a.column_name}`.localeCompare(`${b.table_name}.${b.column_name}`)),
      expected,
      'classify every user foreign key before running removal',
    );
  }
  async digest(sql: string, values: unknown[] = []) {
    const rows = await this.rows(sql, values);

    return { count: rows.length, hash: sha(JSON.stringify(rows)) };
  }
  async personalState(target: Identity) {
    const result: Record<string, { count: number; hash: string }> = {};

    for (const [table, column] of Object.entries(personal))
      result[table] = await this.digest(`SELECT * FROM ${quoted(table)} WHERE ${quoted(column)}=$1 ORDER BY to_jsonb(${quoted(table)})::text`, [target.id]);
    result.api_keys = await this.digest('SELECT * FROM api_keys WHERE reference_id=$1 ORDER BY id', [target.id]);
    result.asset_upload_chunks = await this.digest('SELECT * FROM asset_upload_chunks WHERE upload_id=ANY($1::text[]) ORDER BY upload_id,"offset"', [
      target.uploadIds,
    ]);
    result.ai_messages = await this.digest('SELECT * FROM ai_messages WHERE id=ANY($1::uuid[]) ORDER BY id', [target.messageIds]);
    result.oauth_client_resources = await this.digest('SELECT * FROM oauth_client_resources WHERE client_id=ANY($1::text[]) ORDER BY id', [target.clientIds]);
    result.verifications = await this.digest('SELECT * FROM verifications WHERE identifier=$1 OR value LIKE $2 OR value LIKE $3 ORDER BY id', [
      target.email,
      `%${target.id}%`,
      `%${target.email}%`,
    ]);

    return result;
  }
  async teamState(target: Identity, page: string) {
    const result: Record<string, unknown> = {};

    for (const [table, columns] of Object.entries(retained))
      result[table] = await this.digest(
        `SELECT * FROM ${quoted(table)} WHERE ${columnsOf(columns)
          .map((column) => `${quoted(column)}=$1`)
          .join(' OR ')} ORDER BY to_jsonb(${quoted(table)})::text`,
        [target.id],
      );

    for (const table of ['page_content', 'page_versions'])
      result[table] = await this.digest(`SELECT * FROM ${quoted(table)} WHERE page_id=$1 ORDER BY to_jsonb(${quoted(table)})::text`, [page]);

    return result;
  }
  async user(id: string) {
    const rows = await this.rows('SELECT * FROM users WHERE id=$1', [id]);
    assert.equal(rows.length, 1, 'tombstone user row must exist');

    return rows[0];
  }
  async globalState() {
    const tables = new Set([
      ...Object.keys(personal),
      ...Object.keys(retained),
      'api_keys',
      'ai_messages',
      'asset_upload_chunks',
      'oauth_client_resources',
      'verifications',
      'users',
      'authorization_log',
      'authorization_ids',
      'authorization_nodes',
      'authorization_retries',
      'pages_index',
      'page_content',
      'page_versions',
    ]);

    const result: Record<string, unknown> = {};

    for (const table of [...tables].sort()) result[table] = await this.digest(`SELECT * FROM ${quoted(table)} ORDER BY to_jsonb(${quoted(table)})::text`);

    return result;
  }
  async fault(id: string, install: boolean) {
    if (install) {
      assert.match(id, /^[0-9a-f-]{36}$/);
      await this.client.query(
        `CREATE FUNCTION removal_gate_abort() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='${id}'::uuid AND NEW.name='Former member' THEN RAISE EXCEPTION 'removal gate deferred commit fault'; END IF; RETURN NEW; END $$; CREATE CONSTRAINT TRIGGER removal_gate_abort AFTER UPDATE ON users DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION removal_gate_abort();`,
      );
    } else await this.client.query('DROP TRIGGER IF EXISTS removal_gate_abort ON users; DROP FUNCTION IF EXISTS removal_gate_abort()');
  }
}
