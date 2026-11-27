import { z } from 'zod';

// ---------- Page comments (ADR 0017, ADR 0021) ----------
// A thread anchors to a text range of a document page, or to the page as a
// whole. The anchor is two Yjs relative positions (what
// Y.relativePositionToJSON writes) plus the quoted text; the server stores
// them and never reads them, the client resolves them against the page's
// Y.Doc. A page-level thread has neither. Commenter is the kernel `Comment`
// action. Routes (all `/api/pages/:id/...`, cookie or PAT):
//
//   GET    /comment-threads                                viewer+     -> CommentThreadsResponse
//   POST   /comment-threads                                commenter+  body CreateCommentThreadBody -> 201 { thread }
//   PATCH  /comment-threads/:threadId                      editor+     body SetThreadResolvedBody   -> { thread }
//   POST   /comment-threads/:threadId/comments             commenter+  body CommentBodyInput        -> 201 { thread }
//   PATCH  /comment-threads/:threadId/comments/:commentId  commenter+, own comment, body CommentBodyInput -> { thread }
//   DELETE /comment-threads/:threadId/comments/:commentId  commenter+ and own comment, or page admin -> { thread: CommentThread | null }
//
// Writes need a write-scope token. Deleting the first comment of a thread
// deletes the thread (`thread: null`).

/** The longest comment body, in characters. */
export const COMMENT_BODY_MAX = 10_000;

/** The longest quoted text a thread keeps, in characters. */
export const COMMENT_QUOTE_MAX = 1000;

const yjsIdSchema = z.object({ client: z.number().int().nonnegative(), clock: z.number().int().nonnegative() }).strict();

/** A Yjs relative position as Y.relativePositionToJSON writes it (absent parts are omitted, nulls are accepted). */
export const relativePositionSchema = z
  .object({
    type: yjsIdSchema.nullish(),
    tname: z.string().max(256).nullish(),
    item: yjsIdSchema.nullish(),
    assoc: z.number().int().min(-1).max(1).nullish(),
  })
  .strict()
  .refine((position) => position.item != null || position.type != null || position.tname != null, {
    message: 'a relative position needs an item, a type or a type name',
  });

export type RelativePositionJson = z.infer<typeof relativePositionSchema>;

export const commentBodySchema = z
  .string()
  .max(COMMENT_BODY_MAX, `a comment is at most ${COMMENT_BODY_MAX} characters`)
  .refine((body) => body.trim().length > 0, { message: 'a comment cannot be empty' });

export const commentBodyInputSchema = z.object({ body: commentBodySchema }).strict();

export type CommentBodyInput = z.infer<typeof commentBodyInputSchema>;

/** A text-range thread sends `anchor` and `quote`; a page-level thread sends neither. */
export const createCommentThreadBodySchema = z
  .object({
    anchor: z.object({ start: relativePositionSchema, end: relativePositionSchema }).strict().optional(),
    quote: z
      .string()
      .max(COMMENT_QUOTE_MAX)
      .refine((quote) => quote.trim().length > 0, { message: 'the quoted text cannot be empty' })
      .optional(),
    body: commentBodySchema,
  })
  .strict()
  .refine((input) => (input.anchor === undefined) === (input.quote === undefined), {
    message: 'a thread has both an anchor and a quote, or neither',
  });

export type CreateCommentThreadBody = z.infer<typeof createCommentThreadBodySchema>;

export const setThreadResolvedBodySchema = z.object({ resolved: z.boolean() }).strict();

export type SetThreadResolvedBody = z.infer<typeof setThreadResolvedBodySchema>;

/** An author or resolver. A removed user has the name "Former member" and no username. */
export interface CommentPerson {
  id: string;
  name: string;
  username: string | null;
}

export interface PageComment {
  id: string;
  author: CommentPerson;
  /** Markdown source. Empty for a deleted comment. */
  body: string;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  /** Whether the caller may edit this comment (the author, with the comment right). */
  canEdit: boolean;
  /** Whether the caller may delete this comment (the author with the comment right, or a page administrator). */
  canDelete: boolean;
}

export interface CommentAnchor {
  start: RelativePositionJson;
  end: RelativePositionJson;
}

/** A text-range thread has an anchor and a quote; a page-level thread has neither. */
export type CommentTarget = { anchor: CommentAnchor; quote: string } | { anchor: null; quote: null };

export type CommentThread = CommentTarget & {
  id: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: CommentPerson | null;
  comments: PageComment[];
};

/** GET /api/pages/:id/comment-threads. Each right also needs a write scope for a token. */
export interface CommentThreadsResponse {
  threads: CommentThread[];
  /** Whether the caller may create threads and reply: the kernel `Comment` action, commenter and above. */
  canComment: boolean;
  /** Whether the caller may resolve and reopen threads: the edit right. */
  canResolve: boolean;
}

/** The comment behind a `comment_reply` or `comment_mention` notification. */
export interface CommentNotice {
  commentId: string;
  threadId: string;
  pageId: string;
  space: string;
  pageTitle: string;
  author: CommentPerson;
  /** The start of the comment body, as plain Markdown source. */
  excerpt: string;
}
