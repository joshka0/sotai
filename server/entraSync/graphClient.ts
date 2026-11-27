/**
 * A minimal Microsoft Graph client for the directory sync: one client-credentials
 * token per run, GET with paging, and a retry on 429 and 503 that honours
 * `Retry-After`. Any other failure throws a `GraphError`, which ends the run
 * before it changes anything (reconcile.ts).
 *
 * The base URL and the token authority come from the sign-in configuration
 * (auth/config.ts: ENTRA_GRAPH_URL, ENTRA_ISSUER), so a fake Graph can serve both.
 */
import { z } from 'zod';
import type { EntraConfig } from '../auth/config.js';

const MAX_TRIES = 3;

const REQUEST_TIMEOUT_MS = 30_000;

/** A longer `Retry-After` is cut to this: a run does not sleep for minutes. */
const MAX_RETRY_WAIT_MS = 60_000;

const GRAPH_SCOPE = 'https://graph.microsoft.com/.default';

/** Where a Graph call failed: the token request, a Graph request (with its HTTP status), the network, or a body Sotai cannot read. */
export type GraphFailure = { step: 'token' | 'request'; status: number } | { step: 'network' | 'body' };

export class GraphError extends Error {
  constructor(
    message: string,
    readonly failure: GraphFailure = { step: 'body' },
  ) {
    super(message);
  }
}

const tokenBody = z.object({ access_token: z.string().min(1) });

const pageBody = z.object({ value: z.array(z.unknown()), '@odata.nextLink': z.string().optional() });

function retryWaitMs(response: Response, attempt: number): number {
  const header = response.headers.get('retry-after')?.trim();

  if (header) {
    const seconds = Number(header);
    const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();

    if (Number.isFinite(ms)) return Math.min(MAX_RETRY_WAIT_MS, Math.max(0, ms));
  }

  return Math.min(MAX_RETRY_WAIT_MS, 1000 * attempt);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** `fetch` with at most MAX_TRIES tries; only 429 and 503 are tried again. The caller reads the status. */
async function fetchWithRetry(label: string, url: string, init: RequestInit, options: { signal?: AbortSignal; retry?: boolean } = {}): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    let response: Response;

    try {
      response = await fetch(url, {
        ...init,
        signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new GraphError(`${label} failed: ${error instanceof Error ? error.message : String(error)}`, { step: 'network' });
    }

    if (options.retry === false || (response.status !== 429 && response.status !== 503) || attempt === MAX_TRIES) return response;
    const wait = retryWaitMs(response, attempt);
    await response.body?.cancel();
    await sleep(wait);
  }
}

export interface ListOptions {
  /**
   * An advanced query (an OData cast, `$count`, `$filter` on directory objects): every page, the first and each
   * `@odata.nextLink`, is sent with `ConsistencyLevel: eventual`, as Graph requires.
   */
  advanced?: boolean;
}

export interface GraphClient {
  /** Every item of a collection, following `@odata.nextLink`; each item is checked against `item`. */
  list<A>(path: string, item: z.ZodType<A>, options?: ListOptions): Promise<A[]>;
  /** One resource, or undefined when Graph answers 404. */
  find<A>(path: string, item: z.ZodType<A>): Promise<A | undefined>;
}

export async function connectGraph(entra: EntraConfig, tenant: string, options: { signal?: AbortSignal; retry?: boolean } = {}): Promise<GraphClient> {
  if (!entra.tenantIds.includes(tenant)) throw new GraphError('The Graph tenant is not allowed.');
  const tokenUrl = `${entra.authority}/${tenant}/oauth2/v2.0/token`;

  const tokenResponse = await fetchWithRetry(
    'The Graph token request',
    tokenUrl,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: entra.clientId, client_secret: entra.clientSecret, scope: GRAPH_SCOPE }),
    },
    options,
  );

  if (!tokenResponse.ok)
    throw new GraphError(`The Graph token request answered ${tokenResponse.status}. Check ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET and ENTRA_TENANT_ID.`, {
      step: 'token',
      status: tokenResponse.status,
    });
  const token = tokenBody.safeParse(await tokenResponse.json().catch(() => undefined));

  if (!token.success) throw new GraphError('The Graph token response has no access_token.');
  const headers = { authorization: `Bearer ${token.data.access_token}`, accept: 'application/json' };
  const base = new URL(entra.graphUrl);

  const get = (path: string, advanced = false) => {
    const url = path.startsWith('https://') || path.startsWith('http://') ? path : `${entra.graphUrl}${path}`;

    // A nextLink must stay on the Graph host: the bearer token goes only there.
    if (new URL(url).origin !== base.origin) throw new GraphError('Graph returned a link to another host.');

    return fetchWithRetry(`GET ${new URL(url).pathname}`, url, { headers: advanced ? { ...headers, ConsistencyLevel: 'eventual' } : headers }, options);
  };

  const body = async (response: Response, what: string): Promise<unknown> => {
    if (!response.ok) throw new GraphError(`${what} answered ${response.status}.`, { step: 'request', status: response.status });

    try {
      return await response.json();
    } catch {
      throw new GraphError(`${what} answered a body that is not JSON.`);
    }
  };

  return {
    async list(path, item, options = {}) {
      const items: z.infer<typeof item>[] = [];

      for (let next: string | undefined = path; next;) {
        const what = `GET ${new URL(next, `${entra.graphUrl}/`).pathname}`;
        const page = pageBody.safeParse(await body(await get(next, options.advanced), what));

        if (!page.success) throw new GraphError(`${what} answered a page without a value list.`);

        for (const raw of page.data.value) {
          const parsed = item.safeParse(raw);

          if (!parsed.success) throw new GraphError(`${what} answered an item of the wrong shape.`);
          items.push(parsed.data);
        }

        next = page.data['@odata.nextLink'];
      }

      return items;
    },
    async find(path, item) {
      const response = await get(path);

      if (response.status === 404) {
        await response.body?.cancel();

        return undefined;
      }

      const what = `GET ${path.split('?')[0]}`;
      const parsed = item.safeParse(await body(response, what));

      if (!parsed.success) throw new GraphError(`${what} answered a resource of the wrong shape.`);

      return parsed.data;
    },
  };
}
