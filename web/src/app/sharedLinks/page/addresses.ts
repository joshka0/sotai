/**
 * The links of the list, as the server knows them. The server's link id is the secret token and the address is made of
 * it, and DevTools records every Model, Message and Command argument, so neither ever enters one of them. This module
 * holds both from the answer of the server until the next answer, under a row key that it makes up. The Model, the
 * Messages and the Commands carry only row keys. A row key is never used twice, so a key of an old answer finds nothing.
 */
type Held = Readonly<{ id: string; url: string }>;

let held: ReadonlyMap<string, Held> = new Map();

let counter = 0;

/** Holds the links of this answer and returns their row keys, in the order of the answer. */
export const holdLinks = (links: ReadonlyArray<Held>): ReadonlyArray<string> => {
  const keys = links.map(() => `link-${++counter}`);
  held = new Map(links.map((link, index) => [keys[index]!, { id: link.id, url: link.url }]));

  return keys;
};

export const heldLink = (key: string): Held | undefined => held.get(key);
