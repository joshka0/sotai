import { openDialog, closeDialog } from './dialogs';
import { bodyOf } from './historyBodies';
import { LoadHistory, LoadVersion, RestoreVersion } from './historyCommand';
import { comparisonOf, initHistory } from './historyModel';
import { type Message } from './message';
import { type Model } from './model';
import { type Result } from './update';

/** The History dialog: the versions of the page, one on show, the diff against the one before it, and Restore with its question. Null for a message that is not its own. */
export const historyUpdate = (model: Model, message: Message): Result | null => {
  const state = model.actions.history;
  const target = model.context.actions;
  const locale = model.context.locale;
  const set = (next: Partial<typeof state>, commands: NonNullable<Result['commands']> = []): Result => ({ model: { ...model, actions: { ...model.actions, history: { ...state, ...next } } }, commands });
  const here = !!target && state.open;
  const loadVersion = (rev: number, compare: boolean) => LoadVersion({ pageId: target!.pageId, rev, pagePath: target!.pagePath, compare });

  switch (message._tag) {
    case 'HistoryOpened': return !target || state.open ? { model } : openDialog(model, { history: { ...initHistory, open: true } }, [LoadHistory({ pageId: target.pageId })]);
    case 'HistoryRetried': return here ? set({ list: { _tag: 'Loading' } }, [LoadHistory({ pageId: target.pageId })]) : { model };
    case 'HistoryLoaded': {
      if (!here || target.pageId !== message.pageId) return { model };

      if (message.entries === null) return set({ list: { _tag: 'Failed' } });
      // The newest version is selected at first, and a later read keeps the choice.
      const first = state.selected === null ? message.entries[0] : undefined;

      return set({ list: { _tag: 'Ready', entries: message.entries }, ...(first ? { selected: first.rev, version: { status: 'loading', kind: 'empty', file: null } } : {}) }, first ? [loadVersion(first.rev, false)] : []);
    }

    // The diff stays on while the choice moves, as it did; it then compares against the version before the new one.
    case 'HistoryPicked': {
      if (!here || state.selected === message.rev || state.restoring) return { model };
      const next = { ...state, selected: message.rev };
      const before = comparisonOf(next);
      const read = state.showDiff && before !== undefined && bodyOf(before.rev) === undefined;

      return set({ selected: message.rev, version: { status: 'loading', kind: 'empty', file: null }, comparison: read ? 'loading' : state.showDiff && before ? 'ready' : 'idle', confirming: false },
        [loadVersion(message.rev, false), ...(read ? [loadVersion(before.rev, true)] : [])]);
    }

    case 'VersionLoaded': return !here || target.pageId !== message.pageId || state.selected !== message.rev ? { model }
      : set({ version: { status: message.ok ? 'ready' : 'failed', kind: message.kind, file: message.file } });
    case 'DiffToggled': {
      const before = comparisonOf(state);

      if (!here || !before) return { model };

      if (state.showDiff) return set({ showDiff: false });

      // The version before is read once, when the diff is first asked for.
      return bodyOf(before.rev) !== undefined ? set({ showDiff: true, comparison: 'ready' }) : set({ showDiff: true, comparison: 'loading' }, [loadVersion(before.rev, true)]);
    }

    case 'ComparisonLoaded': return !here || target.pageId !== message.pageId || comparisonOf(state)?.rev !== message.rev ? { model }
      : set({ comparison: message.ok ? 'ready' : 'failed' });
    // Restore waits until the kind of the version is known: the question reads differently for a file page.
    case 'RestoreAsked': return !here || !target.canEdit || state.version.status === 'loading' || state.restoring ? { model } : set({ confirming: true });
    case 'RestoreCancelled': return state.restoring ? { model } : set({ confirming: false });
    case 'RestoreConfirmed': return !here || !target.canEdit || !state.confirming || state.restoring || state.selected === null ? { model }
      : set({ restoring: true }, [RestoreVersion({ pageId: target.pageId, space: target.space, rev: state.selected, locale })]);
    case 'Restored': {
      if (!here || target.pageId !== message.pageId) return { model };

      return message.ok ? closeDialog(model) : set({ restoring: false });
    }

    default: return null;
  }
};
