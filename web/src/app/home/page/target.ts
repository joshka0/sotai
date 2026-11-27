/** The space `/` opens: the remembered one when the list still holds it, else the first. A space the list does not hold is never opened. */
export const targetSpace = (remembered: string | null, slugs: ReadonlyArray<string>): string | null =>
  remembered !== null && slugs.includes(remembered) ? remembered : slugs[0] ?? null;
