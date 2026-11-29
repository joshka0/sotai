import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { normalizeUsername } from '@shared/contracts';
import type { User } from '@shared/contracts';
import { api } from '../api';
import { useApiErrorText } from '../errorText';
import { Modal } from '../ui/Modal';
import { LabeledInput } from '../ui/LabeledInput';
import '../i18n/register';
import { Checkbox } from '../ui/Checkbox';

const FORM_ID = 'edit-user-form';

export interface EditUserDialogProps {
  user: User;
  onClose: () => void;
}

/** PATCH /api/users/:id — name, isAdmin, disabled, and an optional password reset (blank = unchanged). */
export function EditUserDialog({ user, onClose }: EditUserDialogProps) {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const queryClient = useQueryClient();
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? '');
  const [isAdmin, setIsAdmin] = useState(user.isAdmin);
  const [disabled, setDisabled] = useState(user.disabled ?? false);
  const [password, setPassword] = useState('');

  const update = useMutation({
    mutationFn: () =>
      api.updateUser(user.id, {
        name: name.trim(),
        username: username.trim() ? normalizeUsername(username) : null,
        isAdmin,
        disabled,
        ...(password.trim() ? { password: password.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['access', 'matrix'] });
      onClose();
    },
  });

  return (
    <Modal
      title={t('admin.editUser.title', { name: user.name })}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-sm hover:bg-surface-muted dark:hover:bg-surface-muted"
          >
            {t('ui.cancel')}
          </button>
          <button
            type="submit"
            form={FORM_ID}
            disabled={update.isPending || !name.trim()}
            className="rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
          >
            {update.isPending ? t('admin.editUser.saving') : t('admin.editUser.save')}
          </button>
        </>
      }
    >
      <form
        id={FORM_ID}
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate();
        }}
      >
        <p className="text-muted dark:text-muted">{user.email}</p>
        <LabeledInput label={t('auth.name')} required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <LabeledInput
          label={t('settings.username.label')}
          placeholder={t('settings.username.placeholder')}
          minLength={2}
          maxLength={40} // a few chars of slack over the server's 32 so a pasted "@@…" prefix isn't cut before normalizing
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        {username.trim() !== '' && normalizeUsername(username) !== username.trim() && (
          <p className="-mt-2 text-xs text-muted dark:text-muted">
            {t('settings.username.willBeSaved', { username: normalizeUsername(username) })}
          </p>
        )}
        <LabeledInput
          label={t('admin.editUser.newPassword')}
          type="password"
          minLength={8}
          placeholder={t('admin.editUser.newPasswordPlaceholder')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Checkbox checked={isAdmin} onChange={setIsAdmin} label={t('admin.isAdmin')} />
        <Checkbox checked={disabled} onChange={setDisabled} label={t('admin.editUser.disabled')} />
        {update.isError && (
          <p role="alert" className="text-sm text-danger dark:text-danger">
            {errorText(update.error, 'admin.editUser.failed')}
          </p>
        )}
      </form>
    </Modal>
  );
}
