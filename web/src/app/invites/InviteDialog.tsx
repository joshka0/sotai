import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '../formatDate';
import { Check, Copy, Plus, Trash2 } from 'lucide-react';
import { resourceRoles, type ResourceRole } from '../authorization';
import { INVITE_MAX_LIFETIME_DAYS, type InviteInfo } from '@shared/invites';
import { api } from '../api';
import { invitesApi } from './api';
import { useApiErrorText } from '../errorText';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { LabeledInput } from '../ui/LabeledInput';
import { AccessBlockEditor, nextAccessRowId } from '../admin/access/AccessBlockEditor';
import type { AccessBlockRow } from '../admin/access/AccessBlockEditor';
import '../i18n/register';
import { Select } from '../ui/Select';
import { Checkbox } from '../ui/Checkbox';
import { NumberField } from '../ui/NumberField';

export interface InviteDialogProps {
  onClose: () => void;
  /**
   * MembersDialog's use (round 9): the space is fixed (shown as plain text,
   * not a picker) and the free-form multi-space membership list + the
   * instance-admin checkbox are both skipped — a space admin can only ever
   * grant roles in their own space (DEV-PLAN Round 9). The role itself is
   * still a live choice within that one preset space.
   */
  presetSpace?: { space: string; spaceName: string };
}

const ROLE_OPTIONS = resourceRoles;

const INVITES_QUERY_KEY = ['invites'] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "Invite by link" (round 9). GET/POST /api/invites, DELETE
 * /api/invites/:id — instance admin only (server-enforced). An invitation is
 * pinned to one email address, expires, and is used once. Mirrors
 * ApiTokensModal/GitCredentialsSettings' shape: list + create-toggle +
 * one-time reveal + revoke-with-confirm.
 */
export function InviteDialog({ onClose, presetSpace }: InviteDialogProps) {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [creating, setCreating] = useState(false);
  const [justCreated, setJustCreated] = useState<InviteInfo | null>(null);
  const [revoking, setRevoking] = useState<InviteInfo | null>(null);

  const invites = useQuery({ queryKey: INVITES_QUERY_KEY, queryFn: invitesApi.listInvites, retry: false });

  const relevantInvites = (invites.data?.invites ?? []).filter(
    (inv) => !presetSpace || inv.grants.some((m) => m.node === presetSpace.space),
  );

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: INVITES_QUERY_KEY });
  }

  const revoke = useMutation({
    mutationFn: (id: string) => invitesApi.revokeInvite(id),
    onSuccess: () => {
      setRevoking(null);
      invalidate();
    },
    onError: (err) => showToast(errorText(err, 'invites.revokeFailed')),
  });

  return (
    <Modal title={t('invites.title')} onClose={onClose} size="lg">
      {invites.isError ? (
        <p className="text-sm text-muted">{t('invites.notLive')}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {justCreated && <InviteRevealBox invite={justCreated} onDismiss={() => setJustCreated(null)} />}

          {invites.isLoading && <p className="text-sm text-muted">{t('ui.loading')}</p>}
          {invites.data && relevantInvites.length === 0 && <p className="text-sm text-muted">{t('invites.empty')}</p>}

          {relevantInvites.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {relevantInvites.map((inv) => (
                <InviteRow key={inv.id} invite={inv} onRevoke={() => setRevoking(inv)} />
              ))}
            </ul>
          )}

          {creating ? (
            <CreateInviteForm
              presetSpace={presetSpace}
              onCreated={(inv) => {
                setJustCreated(inv);
                setCreating(false);
                invalidate();
                navigator.clipboard
                  .writeText(inv.url)
                  .then(() => showToast(t('invites.linkCopied'), 'info'))
                  .catch(() => {
                    /* best-effort — the reveal box below still has its own copy button */
                  });
              }}
              onCancel={() => setCreating(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex w-fit items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-foreground hover:bg-surface-muted dark:border-border dark:text-muted dark:hover:bg-surface-muted"
            >
              <Plus size={14} aria-hidden="true" /> {t('invites.createLink')}
            </button>
          )}
        </div>
      )}

      {revoking && (
        <ConfirmDialog
          title={t('invites.revokeConfirmTitle')}
          destructive
          confirmLabel={t('ui.revoke')}
          busy={revoke.isPending}
          onCancel={() => setRevoking(null)}
          onConfirm={() => revoke.mutate(revoking.id)}
        >
          {t('invites.revokeConfirmBody')}
        </ConfirmDialog>
      )}
    </Modal>
  );
}

function InviteRevealBox({ invite, onDismiss }: { invite: InviteInfo; onDismiss: () => void }) {
  const { t } = useTranslation('app');
  const [copied, setCopied] = useState(false);

  return (
    <div className="rounded-lg border border-warning bg-warning-muted p-3 dark:border-warning dark:bg-warning-muted">
      <p className="mb-2 text-xs font-medium text-warning dark:text-warning">{t('invites.linkCreated')}</p>
      <div className="flex items-center gap-2">
        {/* Round 19 QA fix (#1-client): server now sends a normalized,
            absolute https URL (PUBLIC_URL fix — see DEV-PLAN Round 19's
            SERVER section); this just displays invite.url exactly as given,
            no client-side scheme/prefix of its own, as a real <a> (was a
            plain <code>) so it actually reads and behaves as a clickable
            link rather than inert text someone has to select by hand.
            target=_blank: this is the *creator's* own already-authenticated
            tab — following the link in place would either bounce them
            through /invite/:token's own "already logged in, sign out?"
            prompt or (worse) tempt them into actually submitting someone
            else's invite from their own session. */}
        <a
          href={invite.url}
          target="_blank"
          rel="noopener noreferrer"
          className="min-w-0 flex-1 truncate rounded bg-surface px-2 py-1.5 font-mono text-xs text-foreground underline decoration-dotted underline-offset-2 hover:text-foreground dark:bg-surface dark:text-foreground dark:hover:text-foreground"
        >
          {invite.url}
        </a>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(invite.url).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
          aria-label={t('ui.copy')}
          title={t('ui.copy')}
          className="shrink-0 rounded-md border border-border p-1.5 text-muted hover:bg-surface-muted dark:border-border dark:text-muted dark:hover:bg-surface-muted"
        >
          {copied ? <Check size={14} className="text-success dark:text-success" /> : <Copy size={14} />}
        </button>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="mt-2 text-xs text-warning underline underline-offset-2 hover:text-warning dark:text-warning dark:hover:text-warning"
      >
        {t('ui.close')}
      </button>
    </div>
  );
}

function InviteRow({ invite, onRevoke }: { invite: InviteInfo; onRevoke: () => void }) {
  const { t, i18n } = useTranslation('app');

  const membershipText =
    invite.grants.map((m) => `${m.node} (${m.role})`).join(', ') || (invite.isAdmin ? '' : '—');

  const expiresText = new Date(invite.expiresAt).toLocaleDateString(dateLocale(i18n.language), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <li className="flex items-center gap-2 rounded-md border border-border px-3 py-2 dark:border-border">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-foreground dark:text-foreground">
          {[membershipText, invite.isAdmin ? t('invites.instanceAdmin') : null].filter(Boolean).join(' + ')}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted dark:text-muted">
          <span>{invite.email}</span>
          {invite.acceptedAt && <span>· {t('invites.accepted')}</span>}
          <span>· {t('invites.expiresAt', { date: expiresText })}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={onRevoke}
        aria-label={t('ui.revoke')}
        title={t('ui.revoke')}
        className="shrink-0 rounded p-1.5 text-muted hover:bg-surface-muted hover:text-danger dark:hover:bg-surface-muted"
      >
        <Trash2 size={14} />
      </button>
    </li>
  );
}

function CreateInviteForm({
  presetSpace,
  onCreated,
  onCancel,
}: {
  presetSpace?: { space: string; spaceName: string };
  onCreated: (invite: InviteInfo) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const showToast = useToast();
  const spaces = useQuery({ queryKey: ['spaces'], queryFn: api.listSpaces, enabled: !presetSpace });

  const [rows, setRows] = useState<AccessBlockRow[]>(
    presetSpace ? [{ id: nextAccessRowId(), space: presetSpace.space, role: 'viewer' }] : [],
  );

  const [isAdmin, setIsAdmin] = useState(false);
  const [expiresInDays, setExpiresInDays] = useState<number | null>(7);
  const [email, setEmail] = useState('');

  const create = useMutation({
    mutationFn: () =>
      invitesApi.createInvite({
        grants: rows.filter((r) => r.space).map((r) => ({ node: r.space, role: r.role })),
        isAdmin,
        email: email.trim(),
        expiresAt: new Date(Date.now() + (expiresInDays ?? 0) * DAY_MS).toISOString(),
      }),
    onSuccess: onCreated,
    onError: (err) => showToast(errorText(err, 'invites.createFailed')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (canSubmit) create.mutate();
  }

  const hasAccess = presetSpace ? rows.length > 0 && rows[0]!.space.length > 0 : rows.some((r) => r.space) || isAdmin;
  const canSubmit = hasAccess && email.trim().length > 0 && expiresInDays !== null;

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-md border border-border p-3 dark:border-border"
    >
      {presetSpace ? (
        <label className="flex items-center gap-2 text-sm text-foreground dark:text-muted">
          {t('invites.presetSpace', { space: presetSpace.spaceName })}
          <Select size="sm"
            value={rows[0]?.role ?? 'viewer'}
            onChange={(e) =>
              setRows([{ id: rows[0]?.id ?? nextAccessRowId(), space: presetSpace.space, role: e.target.value as ResourceRole }])
            }
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        </label>
      ) : (
        <>
          {/* Round 27 §6.4: the same repeatable "space + role" block as
              admin/access/AddPersonDialog.tsx's own access rows — spec's
              explicit "the same access block is reused in the invitation
              dialog" (this is the standalone, non-presetSpace invite flow;
              MembersDialog's own presetSpace invite keeps its single fixed-space
              row above, which is a different shape entirely). */}
          <AccessBlockEditor rows={rows} onChange={setRows} spaceOptions={(spaces.data?.spaces ?? []).map((s) => ({ slug: s.slug, name: s.name }))} />
          <Checkbox checked={isAdmin} onChange={setIsAdmin} label={t('invites.grantInstanceAdmin')} />
        </>
      )}

      <div className="flex flex-wrap gap-3">
        <NumberField
          label={t('invites.expiresInDays')}
          integer
          min={1}
          max={INVITE_MAX_LIFETIME_DAYS}
          value={expiresInDays}
          onChange={setExpiresInDays}
          className="w-36"
        />
      </div>
      <LabeledInput
        label={t('invites.email')}
        type="email"
        required
        placeholder="user@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      {create.isError && (
        <p role="alert" className="text-xs text-danger dark:text-danger">
          {errorText(create.error, 'invites.createFailed')}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-3 py-1.5 text-sm hover:bg-surface-muted dark:hover:bg-surface-muted"
        >
          {t('ui.cancel')}
        </button>
        <button
          type="submit"
          disabled={!canSubmit || create.isPending}
          className="rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
        >
          {create.isPending ? t('invites.creating') : t('invites.createLink')}
        </button>
      </div>
    </form>
  );
}
