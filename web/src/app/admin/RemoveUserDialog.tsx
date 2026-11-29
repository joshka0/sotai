import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { User } from '@shared/contracts';
import { api } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { ConfirmDialog } from '../ui/ConfirmDialog';

export function RemoveUserDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const { t } = useTranslation('app');
  const current = useAuth().user;
  const client = useQueryClient();

  const remove = useMutation({
    mutationFn: () => api.removeUser(user.id, { confirmSelfRemoval: current.id === user.id }),
    onSuccess: async () => {
      onClose();
      await client.invalidateQueries();
    },
  });

  return <ConfirmDialog title={t('admin.removeUser.title', { name: user.name })}
    confirmLabel={t('admin.removeUser.action')} destructive busy={remove.isPending}
    onConfirm={() => remove.mutate()} onCancel={onClose}>
    <p>{t('admin.removeUser.consequence')}</p>
    {current.id === user.id && <p>{t('admin.removeUser.self')}</p>}
    {remove.error && <p role="alert">{remove.error.message}</p>}
  </ConfirmDialog>;
}
