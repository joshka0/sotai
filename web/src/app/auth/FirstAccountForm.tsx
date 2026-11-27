import { Brand } from '../../theme/Brand';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useApiErrorText } from '../errorText';
import { LabeledInput } from '../ui/LabeledInput';
import { authCall, authClient, isRedirect } from './authClient';
import { fetchOnce } from '../api-transport';
import '../i18n/register';

export interface FirstAccountFormProps {
  /** Called after a successful sign-up so the caller re-fetches auth state and swaps to the app. */
  onDone: () => void;
  /** Back to the sign-in form. */
  onBack: () => void;
  credentialFetch?: typeof fetch;
}

/**
 * "Create the first account": offered while GET /api/auth/state reports `signIn.bootstrap`.
 * Only the address in SOTAI_BOOTSTRAP_ADMIN_EMAIL can sign up here, once; it becomes an
 * instance admin (server/auth/signupPolicy.ts). Every other address is refused by the server.
 */
export function FirstAccountForm({ onDone, onBack, credentialFetch = fetchOnce }: FirstAccountFormProps) {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const signUp = useMutation({
    mutationFn: () => authCall(authClient.signUp.email({ name, email, password, fetchOptions: { customFetchImpl: credentialFetch, retry: 0 } })),
    onSuccess: (data) => {
      if (!isRedirect(data)) onDone();
    },
  });

  return (
    <div className="flex h-full items-center justify-center bg-surface p-4 dark:bg-background">
      <div className="w-full max-w-sm">
        <Brand className="mb-4 text-foreground font-semibold" />
        <h1 className="mb-1 text-xl font-semibold text-foreground dark:text-foreground">{t('auth.setup.title')}</h1>
        <p className="mb-6 text-sm text-muted dark:text-muted">{t('auth.setup.subtitle')}</p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            signUp.mutate();
          }}
        >
          <LabeledInput
            label={t('auth.name')}
            required
            autoFocus
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <LabeledInput
            label="Email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <LabeledInput
            label={t('auth.setup.passwordLabel')}
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {signUp.isError && (
            <p role="alert" className="text-sm text-danger dark:text-danger">
              {errorText(signUp.error, 'auth.setup.failed')}
            </p>
          )}
          <button
            type="submit"
            disabled={signUp.isPending}
            className="mt-2 rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground"
          >
            {signUp.isPending ? t('auth.setup.creating') : t('auth.setup.submit')}
          </button>
          <button type="button" onClick={onBack} className="text-sm text-muted underline underline-offset-2 dark:text-muted">
            {t('auth.setup.back')}
          </button>
        </form>
      </div>
    </div>
  );
}
