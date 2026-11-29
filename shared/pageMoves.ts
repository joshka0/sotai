import { z } from 'zod';

export const movePageBodySchema = z.object({
  /** New parent directory path relative to space root; "" for space root. */
  toParentPath: z.string(),
});

export type MovePageBody = z.infer<typeof movePageBodySchema>;

export const copyPageBodySchema = z.object({
  /** Destination space and parent directory. The copied page always gets a fresh id. */
  toSpace: z.string(),
  toParentPath: z.string(),
  /**
   * 03.09.2026: copy together with the children (YES by default). For a
   * directory page (`index.md` + neighbors) and for a page `X.md` with a
   * directory `X/` the whole subtree is copied; every copied file gets a
   * fresh id. `false` — the page alone (the previous behavior).
   */
  includeChildren: z.boolean().default(true),
});

export type CopyPageBody = z.infer<typeof copyPageBodySchema>;

export const duplicatePageBodySchema = z.object({
  /**
   * Title for the copy's root page ("X (copy)", worded by the client in the
   * reader's language). Omitted: the copy keeps the original's title.
   */
  title: z.string().trim().min(1).max(300).optional(),
});

export type DuplicatePageBody = z.infer<typeof duplicatePageBodySchema>;

export const renamePageBodySchema = z.object({ title: z.string().min(1) });

export type RenamePageBody = z.infer<typeof renamePageBodySchema>;
