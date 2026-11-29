import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, Copy } from 'lucide-react';
import type { InviteInfo } from '@shared/invites';
import { api } from '../../api';
import { invitesApi } from '../../invites/api';
import { useApiErrorText } from '../../errorText';
import { Modal } from '../../ui/Modal';
import { LabeledInput } from '../../ui/LabeledInput';
import { useToast } from '../../ui/Toast';
import { AccessBlockEditor } from './AccessBlockEditor';
import type { AccessBlockRow } from './AccessBlockEditor';
import '../../i18n/register';
import { Checkbox } from '../../ui/Checkbox';

const FORM_ID = 'add-person-form';

export interface AddPersonDialogProps {
  onClose: () => void;
}

/**
 * Round 27 §6.4 — "Add a person": one atomic flow closing the owner's
 * scenario end to end. An account is created only by invitation: the
 * invitation is pinned to the email address, carries the instance-admin
 * flag and the access rows, and is used once (POST /api/invites). The
 * person chooses their name and password when they accept it.
 */
export function AddPersonDialog({ onClose }: AddPersonDialogProps) {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const queryClient = useQueryClient();
  const showToast = useToast();

  const [email, setEmail] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [rows, setRows] = useState<AccessBlockRow[]>([]);
  const [createdInvite, setCreatedInvite] = useState<InviteInfo | null>(null);

  // Degrades silently: an empty spaceOptions/copyFrom list just means the
  // access block's space picker and the "copy from" convenience are empty
  // until this resolves — nothing here blocks on it.
  const matrix = useQuery({ queryKey: ['spaces'], queryFn: api.listSpaces, retry: false });

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['users'] });
    queryClient.invalidateQueries({ queryKey: ['access', 'matrix'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'spaces'] });
  }

  const membershipRows = rows.filter((r) => r.space).map((r) => ({ space: r.space, role: r.role }));

  const createInvite = useMutation({
    mutationFn: () => invitesApi.createInvite({ grants: membershipRows.map(r => ({ node: r.space, role: r.role })), isAdmin, email: email.trim() }),
    onSuccess: (invite) => {
      invalidate();
      setCreatedInvite(invite);
      navigator.clipboard
        .writeText(invite.url)
        .then(() => showToast(t('invites.linkCopied'), 'info'))
        .catch(() => {
          /* best-effort — the reveal box below still has its own copy button */
        });
    },
  });

  const pending = createInvite.isPending;
  const error = createInvite.error;
  const canSubmit = email.trim().length > 0;

  function handleSubmit() {
    if (!canSubmit) return;
    createInvite.mutate();
  }

  if (createdInvite) {
    return (
      <Modal title={t('access.addPerson.title')} onClose={onClose}>
        <div className="rounded-lg border border-warning bg-warning-muted p-3 dark:border-warning dark:bg-warning-muted">
          <p className="mb-2 text-xs font-medium text-warning dark:text-warning">{t('invites.linkCreated')}</p>
          <InviteLinkRow url={createdInvite.url} />
          <button
            type="button"
            onClick={onClose}
            className="mt-3 rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground dark:bg-accent dark:text-accent-foreground"
          >
            {t('ui.close')}
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={t('access.addPerson.title')}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-sm hover:bg-surface-muted dark:hover:bg-surface-muted">
            {t('ui.cancel')}
          </button>
          <button
            type="submit"
            form={FORM_ID}
            disabled={pending || !canSubmit}
            className="rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
          >
            {pending ? t('ui.pleaseWait') : t('access.addPerson.save')}
          </button>
        </>
      }
    >
      <form
        id={FORM_ID}
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
      >
        <LabeledInput label="Email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        <p className="-mt-1 text-xs text-muted dark:text-muted">{t('access.addPerson.inviteHint')}</p>

        <div className="flex flex-col gap-1 rounded-md border border-border p-2.5 dark:border-border">
          <Checkbox checked={isAdmin} onChange={setIsAdmin} label={t('admin.isAdmin')} />
          {isAdmin && <p className="text-xs text-muted dark:text-muted">{t('access.addPerson.adminWarning')}</p>}
        </div>

        <AccessBlockEditor
          rows={rows}
          onChange={setRows}
          spaceOptions={(matrix.data?.spaces ?? []).map((s) => ({ slug: s.slug, name: s.name }))}
        />

        {error && (
          <p role="alert" className="text-sm text-danger dark:text-danger">
            {errorText(error, 'access.addPerson.failed')}
          </p>
        )}
      </form>
    </Modal>
  );
}

function InviteLinkRow({ url }: { url: string }) {
  const { t } = useTranslation('app');
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="min-w-0 flex-1 truncate rounded bg-surface px-2 py-1.5 font-mono text-xs text-foreground underline decoration-dotted underline-offset-2 hover:text-foreground dark:bg-surface dark:text-foreground dark:hover:text-foreground"
      >
        {url}
      </a>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => {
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
  );
}
