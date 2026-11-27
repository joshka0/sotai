import { request } from './api-request';
import { visitorHeaders } from '../analytics';
import { createApiTokenBodySchema, updateMyPreferencesBodySchema } from '@shared/contracts';
import type { ApiTokenInfo, OAuthConnectionInfo, CreatedApiToken, AuthState, User } from '@shared/contracts';
import { acceptInviteBodySchema, createInviteBodySchema, type InviteInfo, type InvitePublicInfo } from '@shared/invites';
import type { z } from 'zod';

type UpdateMyPreferencesBody = z.infer<typeof updateMyPreferencesBodySchema>;

type CreateApiTokenBody = z.infer<typeof createApiTokenBodySchema>;

type CreateInviteBody = z.infer<typeof createInviteBodySchema>;

type AcceptInviteBody = z.infer<typeof acceptInviteBodySchema>;

export const authApi = {
  // ---------- auth (round 2) ----------

  /** Public. Drives the client auth gate: signed out (with the sign-in options) or signed in. Sign-in itself is auth/authClient.ts. */
  getAuthState: async () => {
    const state = await request<AuthState>('/api/auth/state', { headers: visitorHeaders() });

    return state;
  },

  // ---------- API tokens + MCP (round 7) ----------

  /** Callers must degrade on a 404 (endpoint landing in parallel on SERVER's side) by hiding the whole section — see app/tokens/ApiTokensModal.tsx. */
  listApiTokens: () => request<{ tokens: ApiTokenInfo[] }>('/api/me/tokens'),

  /** Response includes the plaintext token exactly once — never returned again by any other call. */
  createApiToken: (body: CreateApiTokenBody) =>
    request<CreatedApiToken>('/api/me/tokens', { method: 'POST', body: JSON.stringify(body) }),

  /** Soft revoke. */
  revokeApiToken: (id: string) => request<{ ok: true }>(`/api/me/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /** OAuth connections (claude.ai, ChatGPT, …) the user approved — "Connected apps". */
  listOAuthConnections: () => request<{ connections: OAuthConnectionInfo[] }>('/api/me/oauth-connections'),
  revokeOAuthConnection: (id: string) => request<{ ok: true }>(`/api/me/oauth-connections/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // ---------- preferences (round 10, i18n; round 15 adds username; round 28 adds name) ----------

  /**
   * Returns the updated user (server echoes it back — see
   * server/auth/routes.ts's PATCH handler); `username: null` unsets the
   * @mention handle, while `name` (round 28, the personal-settings dialog)
   * has no "unset" form at all — users.name is NOT NULL, and a blank or
   * whitespace-only value is rejected by the contract schema.
   */
  updateMyPreferences: (body: UpdateMyPreferencesBody) =>
    request<User>('/api/me/preferences', { method: 'PATCH', body: JSON.stringify(body) }),

  // ---------- invites by link (round 9) ----------

  listInvites: () => request<{ invites: InviteInfo[] }>('/api/invites'),

  createInvite: (body: CreateInviteBody) => request<InviteInfo>('/api/invites', { method: 'POST', body: JSON.stringify(body) }),

  revokeInvite: (id: string) => request<{ ok: true }>(`/api/invites/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /** Public, session-free — see getSharedPage's own comment on why request() is still fine here. */
  getInvite: (token: string) => request<InvitePublicInfo>(`/api/invite/${encodeURIComponent(token)}`),

  acceptInvite: (token: string, body: AcceptInviteBody) =>
    request<AuthState>(`/api/invite/${encodeURIComponent(token)}/accept`, { method: 'POST', body: JSON.stringify(body) }),

  acceptInviteAsCurrentUser: (token: string) =>
    request<AuthState>(`/api/invite/${encodeURIComponent(token)}/accept-existing`, { method: 'POST' }),
};
