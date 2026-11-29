import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import parseRange from 'range-parser';

/** Preserve conditional and partial reads when the bytes come from a blob. */
export function sendBytes(request: FastifyRequest, reply: FastifyReply, data: Buffer) {
  const etag = `"${createHash('sha256').update(data).digest('hex')}"`;
  reply.header('ETag',etag).header('Accept-Ranges','bytes');
  const tags=request.headers['if-none-match']?.split(',').map(t=>t.trim().replace(/^W\//,''));

  if (tags?.includes('*') || tags?.includes(etag)) return reply.status(304).send();
  const header=request.headers.range;

  if (header && (!request.headers['if-range'] || request.headers['if-range']===etag)) {
    const ranges=parseRange(data.length,header,{combine:true});

    if (ranges===-1) return reply.header('Content-Range',`bytes */${data.length}`).status(416).send();

    if (ranges!==-2 && ranges.type==='bytes' && ranges.length===1) {
      const {start,end}=ranges[0];

      return reply.header('Content-Range',`bytes ${start}-${end}/${data.length}`).status(206).send(data.subarray(start,end+1));
    }
  }

  return reply.send(data);
}
