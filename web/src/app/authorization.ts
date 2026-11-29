/** The node API has four resource roles and no implicit space membership. */
import { request } from './api-request';
import { shareNodeResultSchema, type GrantPerson } from '@shared/sharing';

export const resourceRoles = ['viewer', 'commenter', 'editor', 'manager'] as const;

export type ResourceRole = typeof resourceRoles[number];

export interface NodeInfo {
    id: string;
    type: 'instance' | 'space' | 'folder' | 'page';
    role: 'none' | ResourceRole;
    can: Record<string, boolean>;
    /** Present only for a caller who may list the node's grants (manager or admin). */
    restricted?: boolean;
    space?: { id: string; name: string; people: number; editors: number };
}

export interface GrantFact {
    $: 'Fact';
    relation: {
        $: 'GrantUser' | 'GrantGroup' | 'GrantAgent' | 'RestrictGrant';
    };
    object: string;
    subject: string;
    value: number;
}

export interface SpaceEntry {
    $: 'SpaceInfo';
    resource: string;
    managers: GrantFact[];
}

const nodeUrl = (id: string) => `/api/nodes/${encodeURIComponent(id)}`;

export const authorization = {
    shareEmail: async (id: string, email: string, role: ResourceRole): Promise<{ ok: true }> => {
        const result = shareNodeResultSchema.parse(await request<unknown>('/api/nodes/share', {
            method: 'POST', body: JSON.stringify({ node: { id }, people: [{ email }], role }),
        }));

        const entry = result.results[0];

        if (!entry) throw new Error('Invalid sharing response');

        if (entry.status === 'error') throw new Error(entry.error);

        return { ok: true };
    },
    node: (id: string) => request<NodeInfo>(nodeUrl(id)),
    grants: (id: string) => request<{
        grants: GrantFact[];
        /** The people the user grants name (B11); email for an instance admin only. */
        people?: GrantPerson[];
    }>(nodeUrl(id) + '/grants'),
    directory: () => request<{
        spaces: SpaceEntry[];
    }>('/api/space-directory'),
    grant: (id: string, type: 'user' | 'group' | 'agent', who: string, role: ResourceRole) => request<{
        ok: true;
    }>(`${nodeUrl(id)}/grants/${type}/${encodeURIComponent(who)}`, { method: 'PUT', body: JSON.stringify({ role }) }),
    revoke: (id: string, type: 'user' | 'group' | 'agent', who: string) => request<{
        ok: true;
    }>(`${nodeUrl(id)}/grants/${type}/${encodeURIComponent(who)}`, { method: 'DELETE' }),
    restrict: (id: string, on: boolean) => request<{
        ok: true;
    }>(nodeUrl(id) + '/restriction', { method: on ? 'PUT' : 'DELETE' }),
    publish: (id: string, on: boolean) => request<{
        ok: true;
    }>(nodeUrl(id) + '/publication', { method: on ? 'PUT' : 'DELETE' }),
    move: (id: string, destination: string) => request<{
        ok: true;
    }>(nodeUrl(id) + '/move', { method: 'POST', body: JSON.stringify({ destination }) }),
    remove: (id: string) => request<{
        ok: true;
    }>(nodeUrl(id), { method: 'DELETE' }),
    /** `restricted` creates the folder already restricted to its creator (a "My notes" folder, ADR 0047). */
    createFolder: (parent: string, name: string, restricted = false) => request<{
        id: string;
    }>('/api/folders', { method: 'POST', body: JSON.stringify(restricted ? { parent, name, restricted } : { parent, name }) }),
    /** The audit of a space, newest first, for its managers. `people` names the persons the entries name. */
    audit: (id: string) => request<{
        entries: unknown[];
        people?: GrantPerson[];
    }>(nodeUrl(id) + '/audit'),
};
