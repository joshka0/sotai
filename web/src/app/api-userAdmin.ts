import type { z } from 'zod';
import type { User, updateUserBodySchema, removeUserBodySchema } from '@shared/contracts';
import { request } from './api-request';

export const userAdminApi = {
  listUsers: () => request<{ users: User[] }>('/api/users'),
  updateUser: (id: string, body: z.infer<typeof updateUserBodySchema>) =>
    request<User>(`/api/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  removeUser: (id: string, body: z.infer<typeof removeUserBodySchema>) =>
    request<void>(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE', body: JSON.stringify(body) }),
};
