export type Case = { id: string; name: string; run: () => Promise<void> };

export const cases: Case[] = [];

export const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name, run });
