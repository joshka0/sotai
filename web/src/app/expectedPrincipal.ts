import { EXPECTED_PRINCIPAL_CODE, EXPECTED_PRINCIPAL_MESSAGE, principalDeclaration, type PrincipalRefusal } from '@shared/expectedPrincipal';
import { captureSession, currentSessionPrincipal, isCurrentSession, signalUnauthorized, subscribeSession } from './fk/session/unauthorized';

export class ExpectedPrincipalError extends Error {
  readonly code = EXPECTED_PRINCIPAL_CODE;
  readonly outcome = 'not-applied';
  constructor(readonly reason: PrincipalRefusal) { super(EXPECTED_PRINCIPAL_MESSAGE); this.name = 'ExpectedPrincipalError'; }
}

export const subscribePrincipal = subscribeSession;

export function documentUserId(): string | undefined { return currentSessionPrincipal(); }

export function isPrincipalRetired(): boolean { return !!currentSessionPrincipal() && !captureSession(); }

export function retirePrincipal(): void { signalUnauthorized(captureSession()); }

export function captureUserId(): string {
  const userId = currentSessionPrincipal();

  if (!captureSession() || !userId) throw new ExpectedPrincipalError('mismatch');

  return userId;
}

export function capturePrincipal(): string {
  if (currentSessionPrincipal() && !captureSession()) throw new ExpectedPrincipalError('mismatch');

  return principalDeclaration(currentSessionPrincipal() ?? null);
}

export function assertPrincipalActive(): void { captureUserId(); }

export function principalForWrite(expected?: string): string {
  const current = capturePrincipal();

  if (expected !== undefined && expected !== current) throw new ExpectedPrincipalError('mismatch');

  return expected ?? current;
}
