import { FocusControl } from './command';
import { controlId } from './placement';
import { ExportPage } from './exportCommand';
import { type Message } from './message';
import { type Model } from './model';
import { type Result } from './update';

/** The Export panel: formats, the table view, Include children and what the last export said. Null for a message that is not its own. */
export const exportUpdate = (model: Model, message: Message): Result | null => {
  const state = model.actions.exports;
  const target = model.context.actions;
  const set = (next: Partial<typeof state>, commands: Result['commands'] = []): Result => ({ model: { ...model, actions: { ...model.actions, exports: { ...state, ...next } } }, commands });
  const focus = state.open ? [FocusControl({ id: controlId('export', state.open) })] : [];

  switch (message._tag) {
    // Opening clears an old warning or error, and starts at the view the grid shows now.
    case 'ExportToggled': return !target || target.fileActions ? { model }
      : state.open ? set({ open: null }) : set({ open: message.placement, feedback: null, viewId: target.table?.activeViewId ?? null });
    case 'ExportClosed': return state.open ? set({ open: null }, message.restoreFocus ? focus : []) : { model };
    case 'ExportChildren': return state.pending ? { model } : set({ children: message.value });
    case 'ExportView': return state.pending ? { model } : set({ viewId: message.value });
    case 'ExportRequested': return !target || target.fileActions || state.pending ? { model }
      : set({ pending: message.format, feedback: null }, [ExportPage({
        pageId: target.pageId, format: message.format, children: state.children, view: target.table ? state.viewId ?? target.table.activeViewId : null,
        path: target.pagePath, title: target.title, locale: model.context.locale })]);
    case 'ExportSettled': {
      if (!target || target.pageId !== message.pageId) return { model };
      const outcome = message.outcome;

      if (outcome._tag === 'Clean') return set({ pending: null, open: null }, focus);

      return set({ pending: null, feedback: outcome._tag === 'Truncated' ? { tone: 'warning', text: outcome.text, detail: outcome.detail } : { tone: 'error', text: outcome.text, detail: null } });
    }

    default: return null;
  }
};
