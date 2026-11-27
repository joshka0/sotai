/**
 * The AWS side of the Bedrock runtime: the deployment's region, the endpoint
 * rules and one shared SDK client per region. Credentials come only from the
 * AWS SDK default credential chain (in EKS: Pod Identity); no credentials
 * object is ever passed to the client and nothing is stored.
 *
 * Refused before any prompt leaves the server (503, reason `configuration`):
 * - `AWS_BEARER_TOKEN_BEDROCK`: bearer keys bypass the pod's IAM identity;
 * - `AWS_ENDPOINT_URL`: it would move every AWS call, including credentials;
 * - `AWS_ENDPOINT_URL_BEDROCK_RUNTIME`, except a loopback HTTP endpoint while
 *   `NODE_ENV=test` (the local acceptance simulator);
 * - an `endpoint_url` in the AWS shared configuration, on the profile or in its
 *   `services` section. The client ignores it anyway; the refusal makes the
 *   misconfiguration visible instead of silent.
 */
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { HttpError } from '../../errors.js';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

const REGION = /^[a-z]{2}(-[a-z]+)+-\d+$/;

function refuse(why: string): never {
  console.warn(`assistant runtime: Bedrock configuration refused: ${why}`);
  throw new HttpError(503, 'Amazon Bedrock is not configured correctly on this server', 'ASSISTANT_RUNTIME_UNAVAILABLE', 'configuration');
}

export interface BedrockEnvironment {
  region: string;
  /** The test simulator's endpoint; null means the SDK's regional AWS endpoint. */
  endpoint: string | null;
}

export async function bedrockEnvironment(env: NodeJS.ProcessEnv = process.env): Promise<BedrockEnvironment> {
  if (env.AWS_BEARER_TOKEN_BEDROCK?.trim()) refuse('AWS_BEARER_TOKEN_BEDROCK is set');

  if (env.AWS_ENDPOINT_URL?.trim()) refuse('AWS_ENDPOINT_URL is set');
  let endpoint: string | null = null;
  const override = env.AWS_ENDPOINT_URL_BEDROCK_RUNTIME?.trim();

  if (override) {
    if (env.NODE_ENV !== 'test') refuse('AWS_ENDPOINT_URL_BEDROCK_RUNTIME is set outside test mode');
    const url = URL.canParse(override) ? new URL(override) : null;

    if (!url || url.protocol !== 'http:' || !LOOPBACK_HOSTS.has(url.hostname)) refuse('the test endpoint is not loopback HTTP');
    endpoint = url.origin;
  }

  const region = env.AWS_REGION?.trim() ?? '';

  if (!REGION.test(region)) refuse('AWS_REGION is missing or invalid');
  const configured = await configuredEndpoint({ region, endpoint });

  if (configured !== undefined && configured !== endpoint) refuse('the AWS shared configuration sets endpoint_url');

  return { region, endpoint };
}

/**
 * The endpoint the AWS SDK itself would read from the environment or the
 * shared configuration files, as an origin; the SDK reads them once per client.
 */
async function configuredEndpoint(environment: BedrockEnvironment): Promise<string | undefined> {
  let url: string | undefined;

  try {
    url = await bedrockClient(environment).config.serviceConfiguredEndpoint?.();
  } catch {
    refuse('the AWS shared configuration cannot be read');
  }

  if (url === undefined) return undefined;

  return URL.canParse(url) ? new URL(url).origin : url;
}

const clients = new Map<string, BedrockRuntimeClient>();

/**
 * One request attempt (no SDK retry), SigV4 only, and only the regional AWS
 * endpoint or the checked test endpoint: configured endpoint URLs are
 * ignored. Shared by concurrent runs:
 * each request carries its own abort signal, and the credential provider
 * refreshes short-lived credentials itself.
 */
export function bedrockClient({ region, endpoint }: BedrockEnvironment): BedrockRuntimeClient {
  const key = `${region} ${endpoint ?? ''}`;
  let client = clients.get(key);

  if (!client) {
    client = new BedrockRuntimeClient({ region, maxAttempts: 1, authSchemePreference: ['sigv4'], ignoreConfiguredEndpointUrls: true, ...(endpoint ? { endpoint } : {}) });
    clients.set(key, client);
  }

  return client;
}
