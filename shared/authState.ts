import type { AnalyticsConfig, DemoInfo, SentryWebConfig, SpaceAccessRole, User } from './contracts.js';
import type { UiLanguage } from './uiLanguage.js';

/** GET /api/auth/state — public; drives the client auth gate. */
export interface AuthState {
  /** The user of the browser session, or null. A token never makes this non-null. */
  user: User | null;
  /** space slug -> my role: explicit space_members rows, plus (round 27) an implicit 'viewer' for every `visibility: 'instance'` space. Instance-admin grants NOTHING extra here — see docs/spec-access.md §1/§2. */
  memberships: Record<string, SpaceAccessRole>;
  /**
   * The interface language an administrator chose for people who have not chosen their own (`instance_settings.ui_lang`).
   * Public, so the sign-in screen has it before a session exists. Absent until an administrator sets one.
   * Precedence: docs/adr/0033-interface-language-precedence.md.
   */
  instanceLanguage?: UiLanguage;
  /** What the sign-in screen offers. Sign-in itself is Better Auth at /api/auth/* (server/auth/http.ts). */
  signIn: AuthSignInOptions;
  /**
   * Public-demo mode (server/demo.ts, SOTAI_DEMO_MODE=1): present ONLY then — absent on every ordinary instance. On the login screen it lists the demo accounts to sign in as; for an authenticated session `accounts` is empty (the header banner needs only the reset interval).
   */
  demo?: DemoInfo;
  /**
   * Optional product analytics (server/analytics.ts): present ONLY when the operator set SOTAI_POSTHOG_KEY. Absent on every ordinary instance, which then never loads or contacts anything.
   */
  analytics?: AnalyticsConfig;
  /**
   * Optional error reporting and the "Report a problem" dialog (server/sentry.ts): present ONLY when the operator set SENTRY_DSN.
   * Absent on every ordinary instance, which then never loads or contacts anything.
   */
  sentry?: SentryWebConfig;
}

export interface AuthSignInOptions {
  /** "Sign in with Microsoft" (Entra) is configured: ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET. Better Auth provider id `entra`. */
  microsoft: boolean;
  /** SOTAI_BOOTSTRAP_ADMIN_EMAIL is set and has not signed up yet: the screen offers "Create the first account". */
  bootstrap: boolean;
}
