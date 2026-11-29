import type { FastifyRequest } from 'fastify';

/** PUBLIC_URL is normally set; this is only the fallback when it's not (round 8: "URL built from PUBLIC_URL, fallback request origin"). */
export function requestOrigin(request: FastifyRequest): string {
  return `${request.protocol}://${request.hostname}`;
}

