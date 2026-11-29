// Direct requests to the fake Graph, as the sync would send them, to check what the fake refuses.

import { APP_ID, GRAPH, ORIGIN, SECRET, TENANT } from './fakeEntra.ts';

export async function graphToken(): Promise<string> {
  const response = await fetch(`${ORIGIN}/${TENANT}/oauth2/v2.0/token`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: APP_ID, client_secret: SECRET, scope: 'https://graph.microsoft.com/.default' }),
  });

  return (await response.json() as { access_token: string }).access_token;
}

/** GET `route` (a path under /v1.0, or an absolute nextLink) with a valid token and exactly the headers given. */
export async function graphGet(token: string, route: string, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
  const response = await fetch(route.startsWith('http') ? route : `${GRAPH}${route}`, { headers: { authorization: `Bearer ${token}`, accept: 'application/json', ...headers } });

  return { status: response.status, body: await response.json().catch(() => null) };
}
