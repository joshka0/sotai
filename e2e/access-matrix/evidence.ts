export type Case = { id: string; name: string; browser?: boolean; run: () => Promise<void> };
