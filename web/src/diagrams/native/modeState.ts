import type { Model } from './model';

export function settleMode(model: Model): Model {
  const request = model.modeRequest;

  if (!request?.prepared || model.pendingEdits.length || model.imageJob || model.textJob) return model;
  const mode = request.mode === 'edit' && model.page?.permission !== 'edit' ? 'view' : request.mode;

  return { ...model, mode, modeRequest: null, gesture: null, selected: null, connectionFrom: null };
}
