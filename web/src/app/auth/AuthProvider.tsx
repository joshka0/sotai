import { createContext, useContext, useEffect } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { SpaceAccessRole, SpaceRole, User } from '@shared/contracts';
import { api } from '../api';
import { fetchWithPrincipal } from '../principalFetch';
import { ExpectedPrincipalError } from '../expectedPrincipal';
import { useSessionProjection } from '../fk/session/projection';
import { resolveSpaceRole } from './roles';
import { LoginScreen } from './LoginScreen';
import { publicHomeUrl, publicPageUrl, publicSiteInfoKey, publicUrlForAppPath } from '../public/publicSite';
import '../i18n/register';

export interface AuthContextValue {
  user: User;
  /** space slug -> my role; instance admins get every space as 'admin' (server-provided). */
  memberships: Record<string, SpaceAccessRole>;
  logout: () => void;
  loggingOut: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * The authenticated user + their space memberships. Only ever called from
 * inside `<AuthProvider>`'s `children` — which AuthProvider itself only
 * renders once GET /api/auth/state confirms a logged-in user — so there is
 * no "logged out" case to handle here; that's the whole point of the gate.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);

  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>, and only once authenticated');

  return ctx;
}

/**
 * Same as `useAuth`, but never throws: `null` outside `<AuthProvider>`
 * (plain `useContext` default) or before auth state resolves. Exists for
 * call sites that render both inside the authed app AND on a session-free
 * surface — collab identity resolution (app/collabIdentity.ts) is the
 * motivating case: a board/document/table opened via a share link renders
 * the exact same collab hooks from OUTSIDE `<AuthProvider>` (see
 * SharedPageView's own docblock for why), and that guest has no user to
 * report — not an error, just the anonymous case.
 */
export function useAuthOptional(): AuthContextValue | null {
  return useContext(AuthContext);
}

/**
 * My role in `space`, or undefined when not a member (see roles.ts for what
 * that means for gating). Round 7 prod-bug fix: prefers `memberships`
 * (AuthProvider's own state, fetched once and only refreshed on explicit
 * invalidation) but falls back to the `['spaces']` list's own per-space
 * `myRole` when `memberships` doesn't know the space yet — see
 * roles.ts's resolveSpaceRole for the full reasoning. `['spaces']` is
 * shared cache (SpaceSwitcher/Sidebar/Breadcrumbs/MembersDialog all query
 * it too), so this adds no real extra fetch in practice.
 */
export function useSpaceRole(space: string | undefined): SpaceRole | undefined {
  const { memberships } = useAuth();
  const { data } = useQuery({ queryKey: ['spaces'], queryFn: api.listSpaces });

  return resolveSpaceRole(memberships, data?.spaces, space);
}

export interface AuthProviderProps {
  children: ReactNode;
}

/** Renders the private gate from the root session projection. */
export function AuthProvider({ children }: AuthProviderProps) {
  const { t } = useTranslation('app');
  const session = useSessionProjection();
  const phase = session.model.phase;

  if (phase._tag === 'Checking' || phase._tag === 'Retiring' || phase._tag === 'AwaitingPrevious' ||
      phase._tag === 'PreviousReleaseFailed' || phase._tag === 'RetryingPrevious') {
    return <CenteredMessage>{t('auth.loading')}</CenteredMessage>;
  }

  if (phase._tag === 'Failed') {
    return <CenteredMessage>{t('auth.connectionError')}{' '}
      <button type="button" onClick={session.refresh} className="underline underline-offset-2">
        {t('auth.retry')}
      </button>
    </CenteredMessage>;
  }

  if (phase._tag === 'Guest') {
    return <GuestGate onDone={session.refresh} signIn={phase.state.signIn} demo={phase.state.demo}
      credentialFetch={(input, init) => fetchWithPrincipal(input, init, expected => {
        if (!session.isCurrent() || (expected !== undefined && expected !== 'anonymous')) throw new ExpectedPrincipalError('mismatch');

        return 'anonymous';
      })} />;
  }

  const value: AuthContextValue = {
    user: phase.state.user,
    memberships: phase.state.memberships,
    logout: session.logout,
    loggingOut: false,
  };

  return <AuthContext.Provider value={value}><SigninParamCleaner />{children}</AuthContext.Provider>;
}

/**
 * What a visitor with no session sees: the login screen — except on an internal link
 * (`/s/:space`, `/s/:space/p/:id`) to a space that has been PUBLISHED, where they are sent on to
 * the public site's page for it instead (replace, so Back does not return to the redirect). Only
 * ever mounted for a logged-out visitor, so a signed-in user pays no extra request. A private
 * space answers 404 to the probe and the login screen shows as before.
 *
 * `?signin=1` (the public site's "Sign in" link, public/publicSite.ts appPageUrl) opts out: the
 * visitor asked for the login screen of a public space, and bouncing them back would make that
 * impossible.
 */
function GuestGate(loginProps: ComponentProps<typeof LoginScreen>) {
  const { t } = useTranslation('app');
  const location = useLocation();
  const navigate = useNavigate();
  const target = publicUrlForAppPath(location.pathname);
  const probe = target !== null && !new URLSearchParams(location.search).has('signin');

  const { data: site, isLoading } = useQuery({
    queryKey: publicSiteInfoKey('path', target?.space ?? ''),
    queryFn: () => api.getPublicSite(target!.space),
    enabled: probe,
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!probe || !site || !target) return;
    const ref = { space: target.space, mode: 'path' as const };
    const url = target.pageId ? publicPageUrl(ref, target.pageId) : publicHomeUrl(ref);
    // The query (?row= deep links into a table) and the hash survive the move.
    navigate(`${url}${location.search}${location.hash}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `target` is derived from pathname
  }, [probe, site, location.pathname, location.search, location.hash, navigate]);

  if (probe && (isLoading || site)) return <CenteredMessage>{t('auth.loading')}</CenteredMessage>;

  return <LoginScreen {...loginProps} />;
}

/** Drops `?signin=1` once the visitor has signed in, so the address bar does not keep a flag that no longer means anything. */
function SigninParamCleaner() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(location.search);

    if (!params.has('signin')) return;
    params.delete('signin');
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash }, { replace: true });
  }, [location.pathname, location.search, location.hash, navigate]);

  return null;
}

function CenteredMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center bg-surface p-4 text-center text-sm text-muted dark:bg-background dark:text-muted">
      {children}
    </div>
  );
}
