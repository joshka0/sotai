import { useLocation, useNavigate } from 'react-router';
import { Brand } from '../../theme/Brand';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { AuthSignInOptions, DemoInfo } from '@shared/contracts';
import { track } from '../../analytics';
import { useApiErrorText } from '../errorText';
import { Button } from '../ui/Button';
import { LabeledInput } from '../ui/LabeledInput';
import { authCall, authClient, isRedirect, MICROSOFT_PROVIDER_ID } from './authClient';
import { fetchOnce } from '../api-transport';
import { FirstAccountForm } from './FirstAccountForm';
import { useSsoError } from './ssoError';
import '../i18n/register';

export interface LoginScreenProps {
  /** Called after a successful sign-in so the caller re-fetches auth state and swaps to the app. */
  onDone: () => void;
  /** GET /api/auth/state's `signIn`: whether "Sign in with Microsoft" and "Create the first account" are offered. */
  signIn: AuthSignInOptions;
  /** GET /api/auth/state's `demo` — present only on a public-demo instance (FOLIO_DEMO_MODE). The "sign in as…" block renders only when it lists accounts. */
  demo?: DemoInfo;
  credentialFetch?: typeof fetch;
}

/** The address to come back to after Microsoft: the current page, so a deep link survives the round trip. */
function currentAddress(): string {
  return window.location.pathname + window.location.search + window.location.hash;
}

function MicrosoftIcon() {
  return <img src="/microsoft.svg" width="16" height="16" alt="" aria-hidden="true" />;
}

/** Shown whenever GET /api/auth/state reports no user (fresh visit or a session dropped mid-use). Localized from localStorage/browser language (round 10) — there's no session yet to carry a profile preference. */
export function LoginScreen({ onDone, signIn, demo, credentialFetch = fetchOnce }: LoginScreenProps) {
  const fetchOptions = { customFetchImpl: credentialFetch, retry: 0 };
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const ssoError = useSsoError();
  const [mode, setMode] = useState<'signIn' | 'firstAccount'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // With Microsoft on, the password form waits behind a link; once opened it stays open, even after a failed attempt.
  const [emailOpened, setEmailOpened] = useState(false);

  const login = useMutation({
    mutationFn: (credentials: { email: string; password: string }) =>
      authCall(authClient.signIn.email({ email: credentials.email, password: credentials.password, fetchOptions })),
    onSuccess: (data, credentials) => {
      // Only a sign-in as one of the public demo accounts is reported, and only the account's short name.
      const account = (demo?.accounts ?? []).find((a) => a.email.toLowerCase() === credentials.email.trim().toLowerCase());

      if (account) track('demo_login', { account: account.email.split('@')[0] ?? 'demo' });

      // An MCP authorization continues at the address in the response; the auth client already opens it.
      if (!isRedirect(data)) onDone();
    },
  });

  // The response names Microsoft's sign-in page; the auth client opens it.
  const microsoft = useMutation({
    mutationFn: () =>
      authCall(authClient.signIn.social({ provider: MICROSOFT_PROVIDER_ID, callbackURL: currentAddress(), errorCallbackURL: currentAddress(), fetchOptions })),
  });

  const demoAccounts = demo?.accounts ?? [];
  // The demo accounts fill the form, so a demo instance shows it open.
  const emailVisible = !signIn.microsoft || demoAccounts.length > 0 || emailOpened;
  const leaving = (login.isSuccess && isRedirect(login.data)) || microsoft.isPending || microsoft.isSuccess;

  if (mode === 'firstAccount') {
    return <FirstAccountForm onDone={onDone} onBack={() => setMode('signIn')} credentialFetch={credentialFetch} />;
  }

  return (
    <div className="flex h-full overflow-y-auto bg-surface p-4 dark:bg-background">
      {/* m-auto (not items-center on the parent): centers a short screen, yet lets a tall one (demo cards on a phone) scroll from its top. */}
      <div className="m-auto w-full max-w-sm">
        <Brand className="mb-4 text-foreground font-semibold" />
        <h1 className="mb-1 text-xl font-semibold text-foreground dark:text-foreground">{t('auth.login.title')}</h1>
        <p className="mb-6 text-sm text-muted dark:text-muted">{t('auth.login.subtitle')}</p>
        {ssoError && (
          <div role="alert" className="mb-4 text-sm text-danger dark:text-danger">
            <p>{t(ssoError.key, { code: ssoError.code })}</p>
            {!ssoError.known && <p className="mt-1 text-xs text-muted dark:text-muted">{t('auth.login.ssoError.code', { code: ssoError.code })}</p>}
          </div>
        )}
        {signIn.microsoft && (
          <div className="mb-4 flex flex-col gap-3">
            <Button variant="primary" autoFocus fullWidth isDisabled={leaving} onPress={() => microsoft.mutate()}>
              <MicrosoftIcon />
              {t('auth.login.microsoft')}
            </Button>
            {microsoft.isError && (
              <p role="alert" className="text-sm text-danger dark:text-danger">
                {errorText(microsoft.error, 'auth.login.ssoError.generic')}
              </p>
            )}
            {!emailVisible && (
              <Button variant="ghost" fullWidth onPress={() => setEmailOpened(true)}>
                {t('auth.login.emailToggle')}
              </Button>
            )}
          </div>
        )}
        {emailVisible && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              login.mutate({ email, password });
            }}
          >
            <LabeledInput
              label="Email"
              type="email"
              required
              autoFocus={!signIn.microsoft || emailOpened}
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <LabeledInput
              label={t('auth.password')}
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {login.isError && (
              <p role="alert" className="text-sm text-danger dark:text-danger">
                {/* QA-3 #9: this used to be `error instanceof ApiError ?
                    error.message : t(...)` — the server's own English
                    ("invalid email or password") under a Ukrainian sign-in
                    heading. errorText() localizes what the server said and
                    keeps this key as the fallback. */}
                {errorText(login.error, 'auth.login.failed')}
              </p>
            )}
            <Button type="submit" variant={signIn.microsoft ? 'secondary' : 'primary'} className="mt-2" isDisabled={login.isPending || leaving}>
              {login.isPending ? t('auth.login.signingIn') : leaving ? t('auth.login.continuing') : t('auth.login.submit')}
            </Button>
          </form>
        )}
        {signIn.bootstrap && (
          <p className="mt-6 text-sm text-muted dark:text-muted">
            {t('auth.login.firstAccountHint')}{' '}
            <button type="button" onClick={() => setMode('firstAccount')} className="font-medium text-foreground underline underline-offset-2 dark:text-foreground">
              {t('auth.login.firstAccount')}
            </button>
          </p>
        )}
        {demoAccounts.length > 0 && (
          <section aria-labelledby="demo-accounts-heading" className="mt-8 border-t border-border pt-6 dark:border-border">
            <h2 id="demo-accounts-heading" className="text-sm font-semibold text-foreground dark:text-foreground">
              {t('auth.demo.heading')}
            </h2>
            <p className="mb-3 mt-1 text-xs text-muted dark:text-muted">{t('auth.demo.hint')}</p>
            <ul className="flex flex-col gap-2">
              {demoAccounts.map((account) => (
                <li key={account.email}>
                  {/* One click fills the form (so a failure is visible next to the fields) and signs in. */}
                  <button
                    type="button"
                    disabled={login.isPending}
                    aria-label={t('auth.demo.signInAs', { name: account.name })}
                    onClick={() => {
                      setEmail(account.email);
                      setPassword(account.password);
                      login.mutate({ email: account.email, password: account.password });
                    }}
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-left hover:bg-surface-muted disabled:opacity-50 dark:border-border dark:bg-surface dark:hover:bg-surface-muted"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-foreground dark:text-foreground">{account.name}</span>
                      {account.role && (
                        <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-xs text-muted dark:bg-surface-muted dark:text-muted">
                          {account.role}
                        </span>
                      )}
                    </span>
                    {account.description && (
                      <span className="mt-0.5 block text-xs text-muted dark:text-muted">{account.description}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted dark:text-muted">
              {demo?.resetHours ? t('auth.demo.note', { count: demo.resetHours }) : t('auth.demo.noteNoInterval')}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
