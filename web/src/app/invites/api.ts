import type { AuthState } from '@shared/contracts';
import { acceptInviteBodySchema, createInviteBodySchema, type InviteInfo, type InvitePublicInfo } from '@shared/invites';
import type { z } from 'zod';
import { request } from '../api-request';

type CreateInviteBody = z.infer<typeof createInviteBodySchema>;

type AcceptInviteBody = z.infer<typeof acceptInviteBodySchema>;

export const invitesApi = {
  listInvites: () => request<{ invites: InviteInfo[] }>('/api/invites'),
  createInvite: (body: CreateInviteBody) => request<InviteInfo>('/api/invites', { method: 'POST', body: JSON.stringify(body) }),
  revokeInvite: (id: string) => request<{ ok: true }>(`/api/invites/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getInvite: (token: string) => request<InvitePublicInfo>(`/api/invite/${encodeURIComponent(token)}`, undefined, { session: false }),
  acceptInvite: (token: string, body: AcceptInviteBody) =>
    request<AuthState>(`/api/invite/${encodeURIComponent(token)}/accept`, { method: 'POST', body: JSON.stringify(body) }, { session: false }),
};
