/**
 * The invitation link that was just made. It holds the token, and DevTools records every Model, Message and Command
 * argument, so it never enters one of them: this module keeps it from the answer of the server until the panel
 * closes, and the Model says only that it is on screen. The server also returns the link in every read of the list,
 * so the owner can read it again.
 */
let held: string | null = null;

export const holdInviteLink = (url: string): void => { held = url; };

export const clearInviteLink = (): void => { held = null; };

export const heldInviteLink = (): string | null => held;
