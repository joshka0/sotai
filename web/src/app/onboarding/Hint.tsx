import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { userSchema, type HintId } from '@shared/contracts';
import { useAuthOptional } from '../auth/AuthProvider';
import { useSessionProjection } from '../fk/session/projection';
import { api } from '../api';

export function Hint({ id, target }: { id: HintId; target: string }) {
  const auth = useAuthOptional();
  const session = useSessionProjection();
  const { t } = useTranslation('app');

  const dismiss = useMutation({
    mutationFn: () => api.updateMyPreferences({ dismissHint: id }),
    onSuccess: user => {
      const decoded = userSchema.safeParse(user);

      if (decoded.success && session.isCurrent()) session.confirmUser(decoded.data);
    },
  });

  if (!auth || auth.user.dismissedHints?.includes(id)) return null;

  return <aside data-hint={id} data-hint-target={target} className="flex shrink-0 flex-wrap items-center gap-2 rounded border border-border bg-surface p-3 text-sm text-foreground">
    <p className="min-w-0 flex-1">{t(`onboarding.hint.${id}`)}</p>
    <button type="button" disabled={dismiss.isPending} onClick={() => dismiss.mutate()} className="rounded border border-border px-2 py-1 focus-visible:outline-2 focus-visible:outline-accent">{t('onboarding.dismiss')}</button>
    {dismiss.isError && <p role="alert">{t('auth.connectionError')}</p>}
  </aside>;
}
