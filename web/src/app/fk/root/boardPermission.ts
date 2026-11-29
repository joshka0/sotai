import type { Model } from './model';

export function localBoardPermission(model: Pick<Model, 'auth' | 'shell'>, space: string): 'edit' | 'view' {
  if (model.auth.phase._tag !== 'Authenticated') return 'view';
  const role = model.auth.phase.state.memberships[space];

  if (role) return role === 'admin' || role === 'editor' ? 'edit' : 'view';
  const context = model.shell.headerContext;

  return context?.space === space && context.canEdit ? 'edit' : 'view';
}
