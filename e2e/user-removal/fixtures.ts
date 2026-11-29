import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { API, type Actor, field, ok, object, PASSWORD } from './http.ts';
import { Database, type Identity } from './database.ts';
import { save, sha } from './evidence.ts';

export interface Target extends Actor, Identity {
  page: string;
  space: string;
  slug: string;
  pat: string;
  oauth: Awaited<ReturnType<API['oauth']>>;
  before: Record<string, unknown>;
  personalBefore: Awaited<ReturnType<Database['personalState']>>;
  kernelPrefix: unknown[];
}

export async function seed(api: API, db: Database, admin: Actor, label: string): Promise<Target> {
  const actor = await api.oidcActor(`${label}@example.com`);
  const name = `Erasure specimen ${label}`;
  ok(await api.http('/api/me/preferences', 'PATCH', { name, username: label }, { cookie: actor.cookie }), 'profile');
  actor.name = name;
  ok(
    await api.http(`/api/users/${actor.id}`, 'PATCH', { password: PASSWORD, isAdmin: true }, { cookie: admin.cookie }),
    'local credential on linked OIDC user',
  );
  const login = await api.login(actor.email);
  ok(login, 'old password positive control');
  const created = ok(await api.http('/api/spaces', 'POST', { name: `Removal ${label}` }, { cookie: actor.cookie }), 'space');
  const space = field(created, 'id');
  const slug = field(created, 'slug');
  ok(await api.http(`/api/nodes/${space}/grants/user/${admin.id}`, 'PUT', { role: 'manager' }, { cookie: actor.cookie }), 'observer grant');
  const page = field(ok(await api.http('/api/pages', 'POST', { parent: space, title: 'Retained specimen' }, { cookie: actor.cookie }), 'page'), 'id');
  ok(await api.http(`/api/pages/${page}`, 'PUT', { markdown: '# Retained specimen\n\nNeutral team body 742901.\n' }, { cookie: actor.cookie }), 'body');
  const pat = await api.pat(actor);
  const oauth = await api.oauth(actor);
  assert.equal((await api.http('/api/spaces', 'GET', undefined, { cookie: actor.cookie })).status, 200, 'cookie control');
  assert.equal((await api.http('/api/spaces', 'GET', undefined, { token: pat })).status, 200, 'PAT control');
  const initialized = await api.mcp(oauth.access);
  assert.equal(initialized.status, 200, 'OAuth control');
  assert.match(initialized.text, /"serverInfo"/, 'OAuth token must initialize the real MCP server');
  await db.client.query('UPDATE users SET image=$2,lang=$3,password_hash=$4,google_sub=$5 WHERE id=$1', [
    actor.id,
    'https://example.com/avatar.png',
    'en',
    'legacy-fixture-hash',
    `legacy-fixture-${label}`,
  ]);
  await db.client.query('UPDATE oauth_clients SET user_id=$2 WHERE client_id=$1', [oauth.clientId, actor.id]);
  const message = await db.insert('ai_conversations', { user_id: actor.id, title: 'Personal conversation', cursor_agent_id: `removal-${randomUUID()}` });
  const conversation = field(message, 'id');
  const msg = field(await db.insert('ai_messages', { conversation_id: conversation, role: 'assistant', content: 'Personal assistant fixture' }), 'id');
  const run = field(await db.insert('ai_runs', { conversation_id: conversation, user_id: actor.id, run_mode: 'ask', status: 'done', message_id: msg }), 'id');
  await db.insert('ai_message_feedback', { message_id: msg, user_id: actor.id, rating: 'up' });
  await db.insert('ai_conversation_surveys', { conversation_id: conversation, user_id: actor.id, after_message_id: msg, answer: 'solved' });
  await db.insert('ai_unanswered_questions', {
    conversation_id: conversation,
    run_id: run,
    user_id: actor.id,
    question: 'Fixture question',
    reason: 'no_answer',
  });
  await db.insert('user_assistant_settings', { user_id: actor.id, cursor_key_enc: Buffer.from('not-an-external-key'), cursor_email: actor.email });
  await db.insert('git_credentials', { user_id: actor.id, host: 'https://git.example.com', provider: 'gitlab', token_enc: Buffer.from('not-an-external-key') });
  await db.insert('confluence_credentials', {
    user_id: actor.id,
    host: 'https://docs.example.com',
    kind: 'cloud',
    email: actor.email,
    token_enc: Buffer.from('not-an-external-key'),
  });
  await db.insert('stars', { user_id: actor.id, kind: 'page', key: page });
  await db.insert('saved_searches', { user_id: actor.id, name: 'Personal search', query: 'specimen', space_slug: slug });
  await db.insert('space_members', { space_slug: slug, user_id: actor.id, role: 'admin' });
  await db.insert('page_access', { page_id: page, owner_id: actor.id });
  await db.insert('page_access_grants', { page_id: page, user_id: actor.id, role: 'editor' });
  const request = field(await db.insert('access_requests', { space_slug: slug, requester_user_id: actor.id, status: 'pending' }), 'id');
  await db.insert('notifications', { user_id: actor.id, kind: 'access_request', access_request_id: request });
  await db.insert('access_requests', { space_slug: slug, requester_user_id: admin.id, status: 'approved', decided_by_user_id: actor.id });
  await db.insert('share_links', { page_id: page, created_by: actor.id, token: randomUUID(), mode: 'view' });
  await db.insert('invites', { created_by: actor.id, email: `pending-${label}@example.com`, token: randomUUID(), expires_at: new Date(Date.now() + 3600000) });
  const resource = `https://example.com/removal/${label}`;
  await db.insert('oauth_resources', { identifier: resource, name: 'Private resource' });
  await db.insert('oauth_client_resources', { client_id: oauth.clientId, resource_id: resource });
  await db.insert('verifications', { identifier: actor.email, value: 'personal-verification-fixture', expires_at: new Date(Date.now() + 3600000) });
  await db.insert('verifications', {
    identifier: `pending-${randomUUID()}`,
    value: JSON.stringify({ userId: actor.id, email: actor.email }),
    expires_at: new Date(Date.now() + 3600000),
  });
  await db.insert('assets', {
    sha256: randomUUID().replaceAll('-', '').padEnd(64, '0'),
    mime: 'text/plain',
    size: 0,
    filename: 'Retained asset',
    created_by: actor.id,
  });
  await db.insert('audit_log', { actor_id: actor.id, action: 'gate.team-history', target: page, meta: { neutral: true } });
  await db.client.query('INSERT INTO instance_assistant_settings(id,updated_by) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET updated_by=$1', [actor.id]);
  await db.insert('space_assistant_settings', { space_slug: slug, cursor_key_enc: Buffer.from('not-an-external-key'), updated_by: actor.id });
  await db.insert('import_jobs', {
    id: `import-${label}-${randomUUID()}`,
    user_id: actor.id,
    job: {
      id: `import-${label}`,
      status: 'done',
      total: 1,
      done: 1,
      currentTitle: null,
      error: null,
      targetSpace: slug,
      report: { imported: [{ id: page, title: 'Retained specimen', url: `/s/${slug}/p/${page}` }], skipped: [], failed: [] },
    },
  });

  const thread = field(
    await db.insert('page_comment_threads', {
      page_id: page,
      anchor_start: { tname: 'content' },
      anchor_end: { tname: 'content' },
      quote: 'Retained specimen',
      created_by: actor.id,
      resolved_at: new Date(),
      resolved_by: actor.id,
    }),
    'id',
  );

  await db.insert('page_comments', { thread_id: thread, author_id: actor.id, body: 'Retained team discussion 742901' });
  await db.insert('notifications', { user_id: admin.id, kind: 'task_assigned', task_page_id: page, assigned_by: actor.id });
  await db.insert('trash_items', {
    space_slug: slug,
    page_id: `trash-${label}`,
    kind: 'doc',
    orig_path: 'old.md',
    title: 'Retained trash',
    deleted_by: actor.id,
    trash_path: `fixture-${label}.md`,
  });
  const uploadId = randomUUID();
  const staged = Buffer.from('Private staged removal specimen');
  await db.insert('asset_upload_sessions', {
    upload_id: uploadId,
    user_id: actor.id,
    credential_kind: 'personalToken',
    credential_id: 'removal-gate-fixture',
    retry_key: randomUUID(),
    space_slug: slug,
    page_id: page,
    asset_mode: 'store',
    filename: 'private-staged.bin',
    size: staged.length,
    sha256: sha(staged),
    state: 'ready',
    next_offset: staged.length,
    expires_at: new Date(Date.now() + 3600000),
    absolute_expires_at: new Date(Date.now() + 86400000),
  });
  await db.insert('asset_upload_chunks', { upload_id: uploadId, offset: 0, bytes: staged });

  const target: Target = {
    ...actor,
    space,
    slug,
    page,
    pat,
    oauth,
    messageIds: [msg],
    clientIds: [oauth.clientId],
    uploadIds: [uploadId],
    before: {},
    personalBefore: {},
    kernelPrefix: [],
  };

  target.personalBefore = await db.personalState(target);

  for (const [table, state] of Object.entries(target.personalBefore)) assert.ok(state.count > 0, `${table} fixture is empty`);
  target.before = await db.teamState(target, page);

  for (const [table, state] of Object.entries(target.before)) assert.ok(object(state).count, `${table} retained fixture is empty`);
  target.kernelPrefix = await db.rows('SELECT * FROM authorization_log ORDER BY sequence');
  assert.ok(target.kernelPrefix.length);
  save(api.folder, `${label}-positive-controls.json`, {
    personal: target.personalBefore,
    team: target.before,
    kernelPrefixCount: target.kernelPrefix.length,
    credentialControls: true,
  });

  return target;
}
