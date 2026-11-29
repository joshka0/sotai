/** A front matter block at the start of pasted text: `---`, a YAML mapping, `---`. */
import * as yamlNS from 'js-yaml';

// js-yaml is CommonJS; under the bundler its namespace may arrive as `default`.
const yaml = ((yamlNS as unknown as { default?: typeof yamlNS }).default ?? yamlNS) as typeof yamlNS;

const BLOCK = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

export interface PastedFrontMatter {
  /** The block's keys with their values, as the YAML says them. */
  properties: Record<string, unknown>;
  /** The text after the block. */
  body: string;
}

/**
 * The properties and the body of `text`, or null when `text` does not start with a front matter block, or the block
 * is not YAML that holds at least one key. The core schema keeps a date as the text it is (the page's front matter
 * is text, and a date value is typed by the space, not by the parser).
 */
export function splitFrontMatter(text: string): PastedFrontMatter | null {
  const match = BLOCK.exec(text);

  if (!match) return null;
  let data: unknown;

  try {
    data = yaml.load(match[1], { schema: yaml.CORE_SCHEMA });
  } catch {
    return null;
  }

  if (data === null || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length === 0) return null;

  return { properties: data as Record<string, unknown>, body: text.slice(match[0].length) };
}
