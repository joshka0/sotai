/** The cache key of one page's threads. The `/events` socket invalidates it when a comment notification arrives. */
export const commentsKey = (pageId: string) => ['comments', pageId] as const;

/** The prefix of every page's comments: a socket that reopened may have missed any of them. */
export const ALL_COMMENTS_KEY = ['comments'] as const;

/** The router state key a link sets to open the comments panel at one thread on arrival (the bell's comment notices). */
export const OPEN_COMMENT_THREAD_STATE = 'sotaiOpenCommentThread';
