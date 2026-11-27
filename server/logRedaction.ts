/**
 * Fastify logs every incoming request's URL. Some URLs carry a bearer secret,
 * which must not end up in the server log: the one-time code and state of an
 * OAuth redirect callback (`?code=…&state=…`), the invite token and the share
 * token in their path segment, a share token in `?share=` and the public-site
 * assistant's `guestToken`. This request serializer is Fastify's default one
 * with each of those replaced by "[redacted]"; every other URL is logged as is.
 */
import type { FastifyRequest } from 'fastify';

/** OAuth/OIDC redirect callbacks of Better Auth (Entra sign-in): `/api/auth/callback/<provider>`. */
const REDACTED_QUERY_PREFIX = '/api/auth/callback/';

/** The token segment of an invite or share URL, API or page: `/api/invite/:token`, `/invite/:token`, `/api/share/:token/links`, `/share/:token.md`. */
const SECRET_PATH_SEGMENT_RE = /^(\/(?:api\/)?(?:invite|share)\/)[^/?#.]+/;

/** Query parameters that are a bearer secret on any path: the public-site assistant's guest token (GET .../assistant/runs/:id/events, .../conversations/:id) and a share token (GET /files/...?share=, the collab socket). */
const SECRET_QUERY_PARAM_RE = /([?&](?:guestToken|share)=)[^&#]*/gi;

export function redactRequestUrl(url: string): string {
  const redacted = url.replace(SECRET_PATH_SEGMENT_RE, '$1[redacted]');
  const q = redacted.indexOf('?');

  if (q === -1) return redacted;

  if (redacted.slice(0, q).startsWith(REDACTED_QUERY_PREFIX)) return `${redacted.slice(0, q)}?[redacted]`;

  return redacted.replace(SECRET_QUERY_PARAM_RE, '$1[redacted]');
}


/** Pass as `logger: { serializers: requestLogSerializers }` (or spread into it). */
export const requestLogSerializers = {
  req(req: FastifyRequest) {
    const version = req.headers?.['accept-version'];

    return {
      method: req.method,
      url: redactRequestUrl(req.url),
      version: Array.isArray(version) ? version[0] : version,
      host: req.host,
      remoteAddress: req.ip,
      remotePort: req.socket?.remotePort,
    };
  },
};
