import { randomUUID } from 'node:crypto';
import { API, type Actor, type Wire, field, ok } from './http.ts';
import { Database, quoted } from './database.ts';

type Write = { table: string; identity: string; owner: string; column: string; send: () => Promise<Wire>; success: number[]; verify?: () => Promise<void> };

type Path = { name: string; prepare: (actor: Actor) => Promise<Write> };

const uuid = () => randomUUID();

export function createFenceFixture(api: API, db: Database, admin: Actor) {
  let serial = 0;
  const actor = async (label: string, isAdmin = false) => api.invite(admin, `fence-${label}-${++serial}`, isAdmin);

  const simple =
    (table: string, route: string, method: string, body: unknown, success = 200, column = 'user_id') =>
    async (user: Actor): Promise<Write> => ({
      table,
      identity: user.id,
      owner: `NEW.${quoted(column)}::text`,
      column,
      send: () => api.http(route, method, body, { cookie: user.cookie }),
      success: [success],
    });

  const conversation = async (user: Actor) =>
    field(await db.insert('ai_conversations', { user_id: user.id, title: 'Fence fixture', cursor_agent_id: `gate-${uuid()}` }), 'id');

  const paths: Path[] = [
    { name: 'emoji-star', prepare: simple('stars', '/api/me/stars/emoji/%F0%9F%8C%B1', 'PUT', { starred: true }) },
    {
      name: 'space-star',
      prepare: async (user) => {
        const space = field(ok(await api.http('/api/spaces', 'POST', { name: `Fence ${serial}` }, { cookie: user.cookie }), 'space-star control'), 'slug');

        return simple('stars', `/api/me/stars/space/${space}`, 'PUT', { starred: true })(user);
      },
    },
    {
      name: 'page-star',
      prepare: async (user) => {
        const space = field(ok(await api.http('/api/spaces', 'POST', { name: `Fence ${serial}` }, { cookie: user.cookie }), 'page-star space'), 'id');
        const page = field(ok(await api.http('/api/pages', 'POST', { parent: space, title: 'Fence page' }, { cookie: user.cookie }), 'page-star page'), 'id');

        return simple('stars', `/api/me/stars/page/${page}`, 'PUT', { starred: true })(user);
      },
    },
    { name: 'saved-search', prepare: simple('saved_searches', '/api/me/saved-searches', 'POST', { name: 'Fence search', query: 'neutral', space: null }, 201) },
    { name: 'personal-token', prepare: simple('api_keys', '/api/me/tokens', 'POST', { name: 'Fence token', scopes: ['read', 'write'] }, 201, 'reference_id') },
    { name: 'agent-token', prepare: simple('api_keys', '/api/agents', 'POST', { maximum: 'editor', scopes: null }, 201, 'reference_id') },
    { name: 'invite', prepare: simple('invites', '/api/invites', 'POST', { email: 'fence-pending@example.com', grants: [] }, 201, 'created_by') },
    {
      name: 'confluence-pat',
      prepare: simple(
        'confluence_credentials',
        '/api/me/confluence-credentials',
        'POST',
        { host: 'https://docs.example.com', kind: 'pat', token: 'local-gate-value' },
        201,
      ),
    },
    {
      name: 'confluence-cloud',
      prepare: simple(
        'confluence_credentials',
        '/api/me/confluence-credentials',
        'POST',
        { host: 'https://docs.example.com', kind: 'cloud', email: 'fixture@example.com', token: 'local-gate-value' },
        201,
      ),
    },
    { name: 'assistant-model', prepare: simple('user_assistant_settings', '/api/assistant/settings/model', 'PUT', { model: 'auto' }) },
    { name: 'assistant-key', prepare: simple('user_assistant_settings', '/api/assistant/settings/key', 'PUT', { apiKey: 'local-gate-value' }) },
    {
      name: 'oauth-consent',
      prepare: async (user) => {
        const consent = await api.oauthConsent(user);

        return simple('oauth_consents', '/api/auth/oauth2/consent', 'POST', consent.body)(user);
      },
    },
    ...['oauth_access_tokens', 'oauth_refresh_tokens'].map((table) => ({
      name: `oauth-refresh-${table}`,
      prepare: async (user: Actor): Promise<Write> => {
        const grant = await api.oauth(user);

        return {
          table,
          identity: user.id,
          owner: 'NEW.user_id::text',
          column: 'user_id',
          success: [200],
          send: () =>
            api.http(
              grant.endpoint,
              'POST',
              new URLSearchParams({ grant_type: 'refresh_token', client_id: grant.clientId, refresh_token: grant.refresh, resource: `${api.stack.base}/mcp` }),
            ),
        };
      },
    })),
    ...['/api/assistant/runs', '/api/assistant/chat/stream'].map((route) => ({
      name: route.endsWith('/runs') ? 'conversation-run' : 'conversation-stream',
      prepare: async (user: Actor): Promise<Write> => {
        // Like the assistant-start fixtures: a run needs a provider key before it creates a conversation.
        ok(await api.http('/api/assistant/settings/key', 'PUT', { apiKey: 'local-gate-value' }, { cookie: user.cookie }), 'conversation key');

        return simple(
          'ai_conversations',
          route,
          'POST',
          { startNew: true, message: 'Neutral fence question', runMode: 'ask' },
          route.endsWith('/runs') ? 202 : 200,
        )(user);
      },
    })),
    ...['ai_messages', 'ai_runs'].map((table) => ({
      name: `assistant-start-${table}`,
      prepare: async (user: Actor): Promise<Write> => {
        const id = await conversation(user);
        ok(await api.http('/api/assistant/settings/key', 'PUT', { apiKey: 'local-gate-value' }, { cookie: user.cookie }), 'assistant start key');

        return {
          table,
          identity: table === 'ai_messages' ? id : user.id,
          owner: table === 'ai_messages' ? '(SELECT user_id::text FROM ai_conversations WHERE id=NEW.conversation_id)' : 'NEW.user_id::text',
          column: table === 'ai_messages' ? 'conversation_id' : 'user_id',
          success: [202],
          send: () =>
            api.http('/api/assistant/runs', 'POST', { conversationId: id, message: 'Neutral fence question', runMode: 'ask' }, { cookie: user.cookie }),
          verify: async () => {
            assert.equal((await db.rows('SELECT count(*)::int AS n FROM ai_messages WHERE conversation_id=$1', [id]))[0].n, 0);
          },
        };
      },
    })),
    {
      name: 'assistant-feedback',
      prepare: async (user) => {
        const id = await conversation(user);
        const message = field(await db.insert('ai_messages', { conversation_id: id, role: 'assistant', content: 'Neutral fixture' }), 'id');

        return simple('ai_message_feedback', `/api/assistant/messages/${message}/feedback`, 'PUT', { rating: 'up' })(user);
      },
    },
    {
      name: 'assistant-survey',
      prepare: async (user) => {
        const id = await conversation(user);
        const message = field(await db.insert('ai_messages', { conversation_id: id, role: 'assistant', content: 'Neutral fixture' }), 'id');

        return simple('ai_conversation_surveys', `/api/assistant/conversations/${id}/survey`, 'POST', { afterMessageId: message, answer: 'solved' }, 201)(user);
      },
    },
    {
      name: 'notification-delivery',
      prepare: async (user) => {
        const requester = await actor('requester');
        const created = ok(await api.http('/api/spaces', 'POST', { name: `Notify ${serial}` }, { cookie: user.cookie }), 'notification space');

        return {
          table: 'notifications',
          identity: user.id,
          owner: 'NEW.user_id::text',
          column: 'user_id',
          success: [201],
          send: () => api.http('/api/access-requests', 'POST', { space: field(created, 'slug') }, { cookie: requester.cookie }),
        };
      },
    },
    {
      name: 'notification-read',
      prepare: async (user) => {
        const space = field(ok(await api.http('/api/spaces', 'POST', { name: `Read ${serial}` }, { cookie: user.cookie }), 'notification-read space'), 'slug');
        const request = field(await db.insert('access_requests', { requester_user_id: admin.id, space_slug: space, status: 'pending' }), 'id');
        await db.insert('notifications', { user_id: user.id, kind: 'access_request', access_request_id: request });

        return simple('notifications', '/api/notifications/read', 'POST', {})(user);
      },
    },
    {
      name: 'access-request',
      prepare: async (user) => {
        ok(await api.http(`/api/users/${user.id}`, 'PATCH', { isAdmin: false }, { cookie: admin.cookie }), 'demote requester');
        const created = ok(await api.http('/api/spaces', 'POST', { name: `Request ${serial}` }, { cookie: admin.cookie }), 'private request space');

        return simple('access_requests', '/api/access-requests', 'POST', { space: field(created, 'slug') }, 201, 'requester_user_id')(user);
      },
    },
    {
      name: 'share-link',
      prepare: async (user) => {
        const space = field(ok(await api.http('/api/spaces', 'POST', { name: `Share ${serial}` }, { cookie: user.cookie }), 'share space'), 'id');
        const page = field(ok(await api.http('/api/pages', 'POST', { parent: space, title: 'Share fence page' }, { cookie: user.cookie }), 'share page'), 'id');
        let token: string | undefined;

        return {
          table: 'authorization_ids',
          identity: user.id,
          owner: "NEW.metadata->>'createdBy'",
          column: 'id',
          success: [201],
          send: async () => {
            const wire = await api.http(`/api/nodes/${page}/share-links`, 'POST', {}, { cookie: user.cookie });

            if (wire.status === 201) token = field(wire.body, 'token');

            return wire;
          },
          verify: async () => {
            if (token) assert.equal((await api.http(`/api/nodes/${page}?share=${token}`)).status, 404, 'removed creator must leave no usable share link');
          },
        };
      },
    },
  ];

  return {
    actor,
    paths,
    get serial() {
      return serial;
    },
  };
}
