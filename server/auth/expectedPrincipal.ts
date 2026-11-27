import type { IncomingHttpHeaders } from 'node:http';
import {
  EXPECTED_PRINCIPAL_HEADER, EXPECTED_PRINCIPAL_QUERY, EXPECTED_PRINCIPAL_CODE,
  EXPECTED_PRINCIPAL_MESSAGE, principalRefusal, type PrincipalRefusal, type WritePrincipal,
} from '../../shared/expectedPrincipal.js';
import { HttpError } from '../errors.js';

export interface WritePrecondition { declaration: unknown }

export class ExpectedPrincipalError extends HttpError {
  constructor(reason: PrincipalRefusal) {
    super(409, EXPECTED_PRINCIPAL_MESSAGE, EXPECTED_PRINCIPAL_CODE, reason);
    this.name = 'ExpectedPrincipalError';
  }
}

export function assertExpectedPrincipal(precondition: WritePrecondition | undefined, actual: WritePrincipal): void {
  if (!precondition) return;
  const reason = principalRefusal(precondition.declaration, actual);

  if (reason) throw new ExpectedPrincipalError(reason);
}

export function httpWritePrecondition(request: { method: string; headers: IncomingHttpHeaders }): WritePrecondition | undefined {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) return undefined;

  return { declaration: request.headers[EXPECTED_PRINCIPAL_HEADER] };
}

export function socketWritePrecondition(headers: IncomingHttpHeaders, url: URL): WritePrecondition {
  const header = headers[EXPECTED_PRINCIPAL_HEADER];
  const values = url.searchParams.getAll(EXPECTED_PRINCIPAL_QUERY);

  if (values.length === 0) return { declaration: header };

  if (values.length !== 1 || (header !== undefined && header !== values[0])) return { declaration: null };

  return { declaration: values[0] };
}
