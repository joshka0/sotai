/**
 * Maps AWS SDK failures to the safe categories of the shared contract, and
 * keeps the credential readiness that the settings API reports. The AWS
 * exception message never leaves this module: only the category and AWS's
 * opaque request ID are kept.
 */
import type { AssistantFailureReason, BedrockCredentialReadiness } from '../../../shared/contracts.js';
import { AssistantProviderError, AssistantRunCancelledError } from '../runtimeErrors.js';

const BY_NAME: Record<string, AssistantFailureReason> = {
  CredentialsProviderError: 'credentials',
  ExpiredTokenException: 'credentials',
  UnrecognizedClientException: 'credentials',
  InvalidSignatureException: 'credentials',
  AccessDeniedException: 'access_denied',
  ResourceNotFoundException: 'configuration',
  ValidationException: 'configuration',
  ThrottlingException: 'throttled',
  ServiceQuotaExceededException: 'throttled',
  ServiceUnavailableException: 'unavailable',
  InternalServerException: 'unavailable',
  ModelNotReadyException: 'unavailable',
  ModelTimeoutException: 'unavailable',
  ModelStreamErrorException: 'stream',
};

function byStatus(status: number | undefined): AssistantFailureReason {
  if (status === 401 || status === 403) return 'access_denied';

  if (status === 429) return 'throttled';

  if (status === 400 || status === 404) return 'configuration';

  return 'unavailable';
}

/** `phase` is `request` until the response stream opens, then `stream`: a broken connection mid-stream is a stream failure. */
export function classifyBedrockError(error: unknown, phase: 'request' | 'stream'): Error {
  if (error instanceof AssistantProviderError || error instanceof AssistantRunCancelledError) return error;
  const failure = error as { name?: unknown; $metadata?: { httpStatusCode?: number; requestId?: string } };
  const name = typeof failure?.name === 'string' ? failure.name : '';
  const status = failure?.$metadata?.httpStatusCode;
  const reason = BY_NAME[name] ?? (phase === 'stream' && status === undefined ? 'stream' : byStatus(status));
  const requestId = failure?.$metadata?.requestId;

  return new AssistantProviderError(reason, typeof requestId === 'string' && /^[\w-]{1,128}$/.test(requestId) ? `request ${requestId}` : undefined);
}

/** Categories that say the selected model cannot be invoked right now with these credentials. */
const UNAVAILABLE: ReadonlySet<AssistantFailureReason> = new Set(['credentials', 'access_denied', 'configuration', 'throttled', 'unavailable']);

let readiness: { revision: number; state: BedrockCredentialReadiness } = { revision: -1, state: 'unchecked' };

/** The outcome of the last model request under policy `revision`; a newer policy starts unchecked. */
export function credentialReadiness(revision: number): BedrockCredentialReadiness {
  return readiness.revision === revision ? readiness.state : 'unchecked';
}

export function recordRequestOutcome(revision: number, outcome: 'ready' | AssistantFailureReason): void {
  if (outcome === 'ready') readiness = { revision, state: 'ready' };
  else if (UNAVAILABLE.has(outcome)) readiness = { revision, state: 'unavailable' };
}
