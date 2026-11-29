import { canEdit, canSnapshot, type CanvasAction, type Model } from './model';

export interface BoardLease { generation: number; lifetime: number; attempt: number }

export type CanvasResult =
  | { type: 'projected' }
  | { type: 'waiting' }
  | { type: 'history'; canUndo: boolean; canRedo: boolean; skipped: number; selected?: string }
  | { type: 'failed'; reason: 'unsupported' | 'failed' };

export interface BoardSurface {
  perform(action: CanvasAction, model: Model, accepted?: number): CanvasResult;
  deleteSelection(model: Model): boolean;
  duplicateSelection(model: Model): boolean;
  connectTarget(model: Model, id: string): boolean;
  insertSticky(model: Model, color: string, point: { x: number; y: number } | null): boolean;
  linkCurrent(id: string, href: string): boolean;
  setLive(live: boolean): void;
  close(): void;
}

export class BoardPort {
  private active: { lease: BoardLease; surface: BoardSurface } | null = null;
  private revision = 0;

  constructor(private readonly current: (lease: BoardLease) => Model | null) {}

  isCurrent(lease: BoardLease): boolean {
    const active = this.active;

    return !!active && this.current(lease)?.status === 'ready' && active.lease.generation === lease.generation &&
      active.lease.lifetime === lease.lifetime && active.lease.attempt === lease.attempt;
  }

  attach(lease: BoardLease, surface: BoardSurface): (() => void) | null {
    if (!this.current(lease)) return null;
    this.active?.surface.close();
    const active = { lease, surface };
    this.active = active;

    return () => { if (this.active === active) this.active = null; };
  }

  perform(lease: BoardLease, action: CanvasAction, accepted?: number): CanvasResult | null {
    const active = this.active;
    const model = this.current(lease);

    if (!active || !model || active.lease.generation !== lease.generation || active.lease.lifetime !== lease.lifetime ||
        active.lease.attempt !== lease.attempt) return null;

    if (action._tag === 'Export') {
      if (!canSnapshot(model) || model.exportPending !== action.format || model.exportAttempt !== action.attempt) return null;
    } else if (action._tag === 'Camera') {
      if (model.status !== 'ready' || model.fontsPending || model.gesture) return null;
    } else if (action._tag === 'FocusElement') {
      if (model.status !== 'ready' || model.fontsPending) return null;
    } else if (action._tag === 'OpenImagePicker') {
      if (!canEdit(model) || model.imageJob || model.imagePickerAttempt !== action.attempt) return null;
    } else if (action._tag === 'InsertImages') {
      if (!canEdit(model) || model.imageJob?.phase !== 'ready' || model.imageJob.token !== action.token) return null;
    } else if (action._tag === 'CommitText') {
      if (model.textJob?.phase !== 'saving' || model.textJob.token !== action.token) return null;
    } else if (action._tag !== 'Project' && action._tag !== 'PrepareMode' && !canEdit(model)) return null;
    const result = active.surface.perform(action, model, accepted);

    if (result.type === 'history') this.revision += 1;

    return result;
  }

  deleteSelection(lease: BoardLease): boolean {
    const active = this.active;
    const model = this.current(lease);

    return !!active && !!model && active.lease.generation === lease.generation && active.lease.lifetime === lease.lifetime &&
      active.lease.attempt === lease.attempt && active.surface.deleteSelection(model);
  }

  duplicateSelection(lease: BoardLease): boolean {
    const active = this.active;
    const model = this.current(lease);

    return !!active && !!model && active.lease.generation === lease.generation && active.lease.lifetime === lease.lifetime &&
      active.lease.attempt === lease.attempt && active.surface.duplicateSelection(model);
  }

  connectTarget(lease: BoardLease, id: string): boolean {
    const active = this.active;
    const model = this.current(lease);

    return !!active && !!model && active.lease.generation === lease.generation && active.lease.lifetime === lease.lifetime &&
      active.lease.attempt === lease.attempt && active.surface.connectTarget(model, id);
  }

  insertSticky(lease: BoardLease, color: string, point: { x: number; y: number } | null): boolean {
    const active = this.active;
    const model = this.current(lease);

    return !!active && !!model && active.lease.generation === lease.generation && active.lease.lifetime === lease.lifetime &&
      active.lease.attempt === lease.attempt && active.surface.insertSticky(model, color, point);
  }

  linkCurrent(lease: BoardLease, id: string, href: string): boolean {
    const active = this.active;
    const model = this.current(lease);

    return !!active && !!model && model.status === 'ready' && active.lease.generation === lease.generation &&
      active.lease.lifetime === lease.lifetime && active.lease.attempt === lease.attempt && active.surface.linkCurrent(id, href);
  }

  historyRevision(): number { return this.revision; }

  close(): void {
    const active = this.active;
    this.active = null;
    active?.surface.close();
  }
}
