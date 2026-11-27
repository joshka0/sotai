import { productName } from '../theme/index.js';

/** The one answer to "no key anywhere" for a run start / model change; generic because the key can come from several places. */
export function assistantNoKeyMessage(): string {
  return `No ${productName()} AI key is configured — add your own key in account settings or ask an administrator`;
}

export function publicAssistantNoKeyMessage(): string {
  return `${productName()} AI is not configured for this site`;
}
