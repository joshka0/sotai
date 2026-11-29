import { FocusControl } from './command';
import { ClearInviteLink, CopyInviteLink, CreateInvite, LoadInvites, RevokeInvite, WaitInviteCopiedClear, validDays } from './inviteCommand';
import { type InviteState } from './inviteModel';
import { type Message } from './message';
import { type Model } from './model';
import { type Result } from './update';

export const REVOKE_INVITE_CANCEL = 'header-invite-revoke-cancel';

/** The invitation panel inside the access dialog: the invitations of the space, a new link for one email address, the link once, and Revoke with its question. Null for a message that is not its own. */
export const inviteUpdate = (model: Model, message: Message): Result | null => {
  const access = model.actions.access;
  const invite = access.invite;

  if (!access.open || !invite) return null;
  const locale = model.context.locale;

  const set = (next: Partial<InviteState>, commands: NonNullable<Result['commands']> = []): Result => ({
    model: { ...model, actions: { ...model.actions, access: { ...access, invite: { ...invite, ...next } } } }, commands });

  const space = access.node.data?.space?.id ?? access.id;

  switch (message._tag) {
    case 'InviteClosed': return { model: { ...model, actions: { ...model.actions, access: { ...access, invite: null } } }, commands: [ClearInviteLink()] };
    case 'InvitesLoaded': return set({ list: { status: message.ok ? 'ready' : 'failed', rows: message.rows } });
    case 'InviteFormOpened': return set({ creating: true, formError: null, role: 'viewer', days: '7', email: '' });
    case 'InviteFormCancelled': return invite.busy ? { model } : set({ creating: false, formError: null });
    case 'InviteRole': return set({ role: message.role });
    case 'InviteDays': return set({ days: message.value });
    case 'InviteEmail': return set({ email: message.value });
    case 'InviteSubmitted': {
      const days = validDays(invite.days);

      if (invite.busy || days === null || invite.email.trim() === '') return { model };

      return set({ busy: true, formError: null }, [CreateInvite({ space, role: invite.role, email: invite.email, days, locale })]);
    }

    case 'InviteCreated': return message.error === null
      ? set({ busy: false, creating: false, reveal: true, copied: false, email: '', formError: null }, [LoadInvites()])
      : set({ busy: false, formError: message.error });
    case 'InviteDismissed': return set({ reveal: false }, [ClearInviteLink()]);
    case 'InviteCopyRequested': return { model, commands: [CopyInviteLink()] };
    case 'InviteCopied': return set({ copied: true }, [WaitInviteCopiedClear()]);
    case 'InviteCopiedCleared': return set({ copied: false });
    case 'InviteRevokeAsked': return invite.revokeBusy ? { model } : set({ revoking: message.id }, [FocusControl({ id: REVOKE_INVITE_CANCEL })]);
    case 'InviteRevokeCancelled': return invite.revokeBusy ? { model } : set({ revoking: null });
    case 'InviteRevokeConfirmed': return invite.revoking === null || invite.revokeBusy ? { model } : set({ revokeBusy: true }, [RevokeInvite({ id: invite.revoking, locale })]);
    case 'InviteRevoked': return message.ok ? set({ revokeBusy: false, revoking: null }, [LoadInvites()]) : set({ revokeBusy: false });
    default: return null;
  }
};
