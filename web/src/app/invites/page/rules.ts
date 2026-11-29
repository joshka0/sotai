import { normalizeUsername, usernameSchema } from '@shared/contracts';
import { type Model } from './model';

export const PASSWORD_MIN = 8;

const REASON_KEY: Readonly<Record<string, string>> = {
  expired: 'invites.accept.reasonExpired',
  revoked: 'invites.accept.reasonRevoked',
  exhausted: 'invites.accept.reasonExhausted',
  not_found: 'invites.accept.reasonNotFound',
};

/** The text of a reason; a missing or unknown reason reads as not found. */
export const reasonKey = (reason: string | null): string => REASON_KEY[reason ?? 'not_found'] ?? 'invites.accept.reasonNotFound';

/** An invite for one address pins it; the typed address counts only when the invite has none. */
export const emailOf = (model: Model): string => model.invite._tag === 'Ready' && model.invite.email ? model.invite.email : model.email;

/** People paste `@name`: any leading `@` is dropped by the server's own username rule, so the check is that rule. */
export const usernameValid = (username: string): boolean => usernameSchema.safeParse(username).success;

export const normalizedUsername = normalizeUsername;

export const canSubmit = (model: Model): boolean =>
  model.name.trim().length > 0 && emailOf(model).trim().length > 0 && model.passwordReady && usernameValid(model.username);

export const busy = (model: Model): boolean => model.accept._tag === 'Pending' || model.accept._tag === 'Done';

/** The first space of an answer's memberships, or the home page. */
export const destinationOf = (preferred: string | null, memberships: Readonly<Record<string, unknown>>): string => {
  const space = preferred ?? Object.keys(memberships)[0];

  return space ? `/s/${encodeURIComponent(space)}` : '/';
};
