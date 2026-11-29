import { canManageNode, invitesByEmail, searchMatches } from '../../accessRules';
import { type Access, initAccess, initHistory } from './accessModel';
import { ChangeAccess, LoadAccessHistory, type Change } from './accessCommand';
import { openDialog } from './dialogs';
import { type Message } from './message';
import { type Model } from './model';
import { type Result } from './update';
import { initInvite } from './inviteModel';
import { LoadInvites } from './inviteCommand';

/** The access dialog of a page or a space: add people, change roles, the restriction. Null for a message that is not its own. */
export const accessUpdate = (model: Model, message: Message): Result | null => {
  const state = model.actions.access;
  const target = model.context.actions;
  const viewer = model.context.viewer;
  const set = (next: Partial<Access>, commands: NonNullable<Result['commands']> = []): Result => ({ model: { ...model, actions: { ...model.actions, access: { ...state, ...next } } }, commands });
  const here = (id: string) => state.open && state.id === id;
  const info = state.node.data ?? undefined;
  const manages = state.open && canManageNode(info, viewer.isAdmin);
  const change = (next: Change): Result => set({ busy: true, error: '' }, [ChangeAccess({ id: state.id, change: next })]);

  switch (message._tag) {
    case 'AccessOpened': return state.open ? { model } : openDialog(model, { access: { ...initAccess, restricted: state.restricted, open: true, id: message.id, title: message.title } });
    case 'GotPageNode': return target?.pageId === message.pageId && state.restricted !== message.restricted ? set({ restricted: message.restricted }) : { model };
    case 'GotNode': return here(message.id) ? set({ node: { status: message.status, data: message.node } }) : { model };
    case 'GotGrants': return here(message.id) ? set({ grants: { status: message.status, data: message.grants } }) : { model };
    case 'GotGrantPeople': return here(message.id) ? set({ people: message.people }) : { model };
    case 'GotUsers': return state.open ? set({ users: message.users }) : { model };
    case 'GotIntegrationHealth': return state.open && viewer.isAdmin ? set({ emailSharing: message.emailSharing }) : { model };
    case 'AccessQuery': return state.open ? set({ query: message.value, picked: null, activePerson: -1 }) : { model };
    case 'AccessPersonActive': return state.open ? set({ activePerson: message.index }) : { model };
    case 'AccessPicked': return state.open ? set({ picked: message.id, query: message.label, activePerson: -1 }) : { model };
    case 'AccessRole': return state.open ? set({ role: message.role }) : { model };
    case 'AccessShowAll': return state.open ? set({ showAll: true }) : { model };
    // The history is for a reader of the space audit. It is read when the section opens, not before.
    case 'AccessHistoryToggled': {
      if (!state.open || info?.type !== 'space' || info.can.audit !== true) return { model };

      return state.history.open ? set({ history: initHistory }) : set({ history: { ...initHistory, open: true } }, [LoadAccessHistory({ id: state.id })]);
    }

    case 'AccessHistoryShowAll': return state.open && state.history.open ? set({ history: { ...state.history, showAll: true } }) : { model };
    case 'GotAccessHistory': return here(message.id) && state.history.open
      ? set({ history: { ...state.history, status: message.ok ? 'ready' : 'error', lines: message.ok ? message.lines : [] } }) : { model };
    case 'AccessSubmitted': {
      if (!manages || state.busy) return { model };

      // A manager who is not an instance admin has no people directory: an exact email goes to sotai_share_node (ADR 0038).
      if (!viewer.isAdmin && (info?.type === 'folder' || info?.type === 'page')) {
        const email = state.query.trim();

        return email ? change({ _tag: 'EmailGrant', email, role: state.role }) : set({ error: 'Type an email address.' });
      }

      const matches = searchMatches(state.users ?? [], state.grants.data ?? [], state.query, state.picked);

      // An address nobody has yet opens the invitation panel.
      if (invitesByEmail(viewer.isAdmin, state.picked, state.query, matches.length)) return set({ invite: initInvite }, [LoadInvites()]);

      if (!state.picked) return set({ error: viewer.isAdmin ? 'Pick a person from the list, or type an email address.' : 'Only an admin can add people here.' });

      return change({ _tag: 'Grant', kind: 'user', subject: state.picked, role: state.role, added: true });
    }

    case 'AccessRoleChanged': return manages && !state.busy ? change({ _tag: 'Grant', kind: message.kind, subject: message.subject, role: message.role, added: false }) : { model };
    case 'AccessRemoved': return manages && !state.busy ? change({ _tag: 'Revoke', kind: message.kind, subject: message.subject }) : { model };
    case 'AccessRestricted': return manages && !state.busy && info?.can.manage === true ? change({ _tag: 'Restrict', on: message.restricted }) : { model };
    case 'AccessChanged': {
      if (!here(message.id)) return { model };

      // An open history reads again after a change, so the new entry shows.
      return set(message.error === null ? { busy: false, error: '', ...(message.added ? { picked: null, query: '' } : {}) } : { busy: false, error: message.error },
        message.error === null && state.history.open ? [LoadAccessHistory({ id: state.id })] : []);
    }

    default: return null;
  }
};
