import { FocusControl } from './command';
import { CopyShare, CreateShare, LoadShares, RevokeShare } from './shareCommand';
import { type Message } from './message';
import { type Model } from './model';
import { controlId } from './placement';
import { type Result } from './update';

export const REVOKE_CANCEL = 'header-share-revoke-cancel';

/** The Share panel: the links of the page, Create link, Copy, Revoke with its question, and the Markdown and expiry choices. Null for a message that is not its own. */
export const shareUpdate = (model: Model, message: Message): Result | null => {
  const state = model.actions.share;
  const target = model.context.actions;
  const locale = model.context.locale;
  const set = (next: Partial<typeof state>, commands: Result['commands'] = []): Result => ({ model: { ...model, actions: { ...model.actions, share: { ...state, ...next } } }, commands });
  const allowed = !!target && target.canEdit;
  /** A message names a link by its row key. A key that no row has is not a link. */
  const listed = (key: string): boolean => state.links?.includes(key) ?? false;

  switch (message._tag) {
    // Opening reads the links again. A failed read shows the failure line and no list.
    case 'ShareToggled': return !allowed ? { model } : state.open ? set({ open: null, revoking: null })
      : set({ open: message.placement, failed: false }, [LoadShares({ pageId: target.pageId })]);
    case 'ShareClosed': return state.open ? set({ open: null, revoking: null }, message.restoreFocus ? [FocusControl({ id: controlId('share', state.open) })] : []) : { model };
    case 'ShareLoaded': return !target || target.pageId !== message.pageId ? { model } : set(message.keys === null ? { failed: true, links: [] } : { failed: false, links: message.keys });
    case 'ShareMarkdown': return set({ markdown: message.value });
    case 'ShareExpiry': return set({ expiry: message.value });
    case 'ShareCreateRequested': return !allowed || state.creating ? { model }
      : set({ creating: true }, [CreateShare({ pageId: target.pageId, expiresAt: state.expiry === '' ? null : state.expiry, locale })]);
    case 'ShareCreated': {
      if (!target || target.pageId !== message.pageId) return { model };

      // The new answer has new row keys: a question about a key of the old answer is closed.
      return set(message.keys === null ? { creating: false } : { creating: false, failed: false, revoking: null, links: message.keys });
    }

    case 'ShareCopyRequested': return !listed(message.id) ? { model } : { model, commands: [CopyShare({ id: message.id, markdown: state.markdown, locale })] };
    case 'ShareRevokeAsked': return !allowed || state.busy || !listed(message.id) ? { model } : set({ revoking: message.id }, [FocusControl({ id: REVOKE_CANCEL })]);
    case 'ShareRevokeCancelled': return state.busy ? { model } : set({ revoking: null });
    case 'ShareRevokeConfirmed': return !allowed || state.busy || state.revoking === null ? { model }
      : set({ busy: true }, [RevokeShare({ id: state.revoking, pageId: target.pageId, locale })]);
    case 'ShareRevoked': {
      if (!target || target.pageId !== message.pageId) return { model };

      return set(message.ok ? { busy: false, revoking: null, failed: message.keys === null, links: message.keys ?? [] } : { busy: false });
    }

    default: return null;
  }
};
