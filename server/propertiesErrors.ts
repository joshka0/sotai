/** The properties etag and its 409, split out so properties.ts stays small. */
import { createHash } from 'node:crypto';
import type { PagePropertiesResponse } from '../shared/contracts.js';
import { HttpError } from './errors.js';

export function frontmatterEtag(blockText: string): string | null {
  return blockText ? createHash('sha1').update(blockText, 'utf8').digest('hex') : null;
}

/** 409 of a save whose etag no longer matches; carries the current state for the response body. */
export class PropertiesConflictError extends HttpError {
  constructor(public current: PagePropertiesResponse) {
    super(409, 'the front matter changed since it was read');
  }
}
