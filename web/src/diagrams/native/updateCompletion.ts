import { settleMode } from './modeState';
import type { Message, Model } from './model';

export function updateCompletion(model: Model, message: Extract<Message, { _tag: 'ExportFinished' | 'TextFinished' | 'ImageFinished' | 'EditFinished' | 'HistoryChanged' }>): Model {
  switch (message._tag) {
    case 'ExportFinished': {
      if (!model.exportPending || model.exportAttempt !== message.attempt) return model;
      const missingGlyphs = message.ok ? message.missing ?? [] : [];
      const notice = !message.ok ? 'exportFailed' : missingGlyphs.length ? 'missingGlyphs' : null;

      return { ...model, exportPending: null, missingGlyphs, notice };
    }

    case 'TextFinished': {
      if (model.textJob?.token !== message.token) return model;

      if (!message.ok) return { ...model, textJob: { token: message.token, phase: 'failed' }, notice: 'failed' };
      const fresh = message.historyRevision !== undefined && message.historyRevision >= model.historyRevision;

      return settleMode({ ...model, textJob: null,
        historyRevision: fresh ? message.historyRevision ?? model.historyRevision : model.historyRevision,
        canUndo: fresh ? message.canUndo : model.canUndo, canRedo: fresh ? message.canRedo : model.canRedo,
        notice: fresh ? null : model.notice });
    }

    case 'ImageFinished': {
      if (model.imageJob?.token !== message.token) return model;
      const fresh = message.historyRevision !== undefined && message.historyRevision >= model.historyRevision;

      return settleMode({ ...model, imageJob: null,
        historyRevision: fresh ? message.historyRevision ?? model.historyRevision : model.historyRevision,
        canUndo: message.ok && fresh ? message.canUndo : model.canUndo, canRedo: message.ok && fresh ? message.canRedo : model.canRedo,
        notice: message.ok ? fresh ? null : model.notice : message.reason ?? 'imageFailed' });
    }

    case 'EditFinished': {
      if (!model.pendingEdits.includes(message.id)) return model;
      const fresh = message.historyRevision !== undefined && message.historyRevision >= model.historyRevision;

      return settleMode({ ...model, pendingEdits: model.pendingEdits.filter(id => id !== message.id),
        historyRevision: fresh ? message.historyRevision ?? model.historyRevision : model.historyRevision,
        canUndo: message.ok && fresh ? message.canUndo : model.canUndo, canRedo: message.ok && fresh ? message.canRedo : model.canRedo,
        selected: message.ok && !message.skipped && message.selected && message.selectionSource === model.selected
          ? message.selected : model.selected,
        ...((message.ok && message.skipped > 0 || !message.ok && message.reason === 'unsupported') && message.accepted !== undefined
          ? { noticeAccepted: message.accepted } : {}),
        notice: message.ok ? message.skipped > 0 ? 'conflict' : fresh ? null : model.notice : message.reason });
    }

    case 'HistoryChanged': {
      const fresh = message.historyRevision >= model.historyRevision;

      return { ...model, historyRevision: fresh ? message.historyRevision : model.historyRevision,
        canUndo: fresh ? message.canUndo : model.canUndo, canRedo: fresh ? message.canRedo : model.canRedo,
        notice: message.skipped > 0 ? 'conflict' : fresh ? null : model.notice };
    }
  }
}
