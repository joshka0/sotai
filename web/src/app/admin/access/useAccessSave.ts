import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AccessBatchChange, AccessBatchResult } from '@shared/accessBatch';
import { request } from '../../api-request';

export const accessRoles = ['none', 'viewer', 'commenter', 'editor', 'manager'] as const;

export type AccessRole = (typeof accessRoles)[number];

export const accessMatrixKey = ['access-matrix'] as const;

/** A save in flight shows the chosen role; a refused or failed save shows the original role and the reason. */
export type CellState = { saving: string } | { refused: string };

export const cellKey = (space: string, type: string, id: string) => JSON.stringify([space, type, id]);

/**
 * Role changes on the Access page, one change per request: each control saves on change as a one-change
 * POST /api/admin/access/batch, locks while saving and shows a refusal beside itself. The Spaces, People and
 * Grid tabs share it, so a change saves the same way wherever it is made.
 */
export function useAccessSave() {
  const client = useQueryClient();
  const [cells, setCells] = useState<Record<string, CellState>>({});

  const settle = (id: string, state?: CellState) =>
    setCells((current) => {
      const next = { ...current };

      if (state) next[id] = state;
      else delete next[id];

      return next;
    });

  async function save(change: AccessBatchChange) {
    const id = cellKey(change.space, change.subject.type, change.subject.id);
    settle(id, { saving: change.role });

    try {
      const result = await request<AccessBatchResult>('/api/admin/access/batch', { method: 'POST', body: JSON.stringify({ changes: [change] }) });

      if (result.ok) {
        await client.invalidateQueries({ queryKey: accessMatrixKey });
        settle(id);
      } else settle(id, { refused: result.refusals[0]?.reason ?? 'Refused' });
    } catch (e) {
      settle(id, { refused: e instanceof Error ? e.message : String(e) });
    }
  }

  return { cells, save };
}
