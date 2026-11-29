import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/AuthProvider';

export function NoSpace() {
  const { t } = useTranslation('app');
  const { logout, loggingOut } = useAuth();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return <main data-testid="no-space" className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
    <div className="max-w-md space-y-4">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">{t('onboarding.noSpace.title')}</h1>
      <p>{t('onboarding.noSpace.body')}</p>
      <button onClick={logout} disabled={loggingOut} className="rounded border border-border px-4 py-2 focus-visible:outline-2 focus-visible:outline-accent">{t('auth.userMenu.signOut')}</button>
    </div>
  </main>;
}
