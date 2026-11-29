export const EXPECTED_PRINCIPAL_HEADER = 'x-sotai-expected-principal';

export const EXPECTED_PRINCIPAL_QUERY = 'expectedPrincipal';

export const EXPECTED_PRINCIPAL_CODE = 'EXPECTED_PRINCIPAL_MISMATCH';

export const EXPECTED_PRINCIPAL_CLOSE_CODE = 4409;

export const EXPECTED_PRINCIPAL_MESSAGE = 'Your sign-in changed. This request was not applied. Reload to continue.';

export type PrincipalRefusal = 'missing' | 'invalid' | 'mismatch';

export type WritePrincipal =
  | { kind: 'anonymous' }
  | { kind: 'session' | 'credential'; userId: string };

export interface ExpectedPrincipalFailure {
  error: string;
  code: typeof EXPECTED_PRINCIPAL_CODE;
  reason: PrincipalRefusal;
}

export function principalDeclaration(userId: string | null): string {
  return userId === null ? 'anonymous' : `user:${userId}`;
}

/** Pure admission policy. The declaration never supplies authority. */
export function principalRefusal(declaration: unknown, actual: WritePrincipal): PrincipalRefusal | undefined {
  if (declaration === undefined) return actual.kind === 'session' ? 'missing' : undefined;

  if (typeof declaration !== 'string') return 'invalid';

  if (declaration === 'anonymous') return actual.kind === 'anonymous' ? undefined : 'mismatch';

  if (!declaration.startsWith('user:')) return 'invalid';
  const userId = declaration.slice(5);

  if (userId.length === 0 || userId.length > 256 || /[\s,\u0000-\u001f\u007f]/u.test(userId)) return 'invalid';

  return actual.kind !== 'anonymous' && actual.userId === userId ? undefined : 'mismatch';
}

export function isExpectedPrincipalFailure(value: unknown): value is ExpectedPrincipalFailure {
  return typeof value === 'object' && value !== null
    && 'code' in value && value.code === EXPECTED_PRINCIPAL_CODE
    && 'error' in value && typeof value.error === 'string'
    && 'reason' in value && (value.reason === 'missing' || value.reason === 'invalid' || value.reason === 'mismatch');
}
