/**
 * The share links of the open page, with their ids and addresses. The server's link id is the secret token and the
 * addresses are made of it, and DevTools records every Model, Message and Command argument, so neither ever enters one
 * of them: this module holds both from the answer of the server until the next answer, under a row key that it makes
 * up. The Model, the Messages and the Commands carry only row keys. A row key is never used twice, so a key of an old
 * answer finds nothing. The server returns the addresses on every read, so a link is not shown once: the owner can read
 * it again whenever the panel opens.
 */
export type HeldLink = Readonly<{ id: string; url: string; mdUrl: string }>;

let held: ReadonlyMap<string, HeldLink> = new Map();

let counter = 0;

/** Holds the links of this answer and returns their row keys, in the order of the answer. */
export const holdLinks = (links: ReadonlyArray<HeldLink>): ReadonlyArray<string> => {
  const keys = links.map(() => `share-${++counter}`);
  held = new Map(links.map((link, index) => [keys[index]!, { id: link.id, url: link.url, mdUrl: link.mdUrl }]));

  return keys;
};

export const heldLink = (key: string): HeldLink | undefined => held.get(key);

/** The held link that the server knows by this id, for the link that a create just made. */
export const heldLinkOfId = (id: string): HeldLink | undefined => [...held.values()].find(link => link.id === id);
