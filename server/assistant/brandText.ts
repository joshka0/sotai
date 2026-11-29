import { productName } from '../theme/index.js';

export function assistantBrandName(): string {
  return productName().replace(/[\\`*_{}\[\]()#+.!|$-]/g, character => `\\${character}`);
}

/** Only shipped templates use these fields; user pages and agent rules remain data. */
export function renderAssistantText(source: string): string {
  return source.replace(/\{\{productName(Json)?\}\}/g, (_match, json: string | undefined) =>
    json ? JSON.stringify(productName()).slice(1, -1) : assistantBrandName());
}
