import { useMemo } from 'react';
import { splitAnswer } from '@shared/assistantAnswerSegments';
import { AssistantAnswerUi } from './AssistantAnswerUi';
import { renderChatMarkdown } from './chatMarkdown';

/**
 * Tailwind arbitrary-variant rules compacting rehype's default block/inline
 * elements to read well in this panel's ~440px width — see chatMarkdown.ts
 * for the sanitize-then-stringify pipeline that produces the HTML this
 * wraps. Kept as one shared class string rather than duplicated per call
 * site (there's only the one, but it's a mouthful).
 */
const CHAT_MARKDOWN_CLASS =
  'sotai-chat-md text-sm [&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 ' +
  '[&_li]:my-0.5 [&_h1]:mt-2 [&_h2]:mt-2 [&_h3]:mt-2 [&_h1]:mb-1 [&_h2]:mb-1 [&_h3]:mb-1 [&_h1]:text-base [&_h2]:text-base ' +
  '[&_h3]:text-sm [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_p:first-child]:mt-0 [&_h1:first-child]:mt-0 ' +
  '[&_h2:first-child]:mt-0 [&_h3:first-child]:mt-0 [&_p:last-child]:mb-0 [&_blockquote]:my-1 [&_blockquote]:border-l-2 ' +
  '[&_blockquote]:border-border [&_blockquote]:pl-2 [&_blockquote]:text-muted dark:[&_blockquote]:border-border ' +
  'dark:[&_blockquote]:text-muted [&_code]:rounded [&_code]:bg-surface-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[13px] ' +
  'dark:[&_code]:bg-surface-muted [&_pre]:my-1 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-surface-muted [&_pre]:p-2 ' +
  'dark:[&_pre]:bg-surface-muted [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:my-1 [&_table]:text-xs [&_th]:border ' +
  '[&_td]:border [&_th]:border-border [&_td]:border-border dark:[&_th]:border-border dark:[&_td]:border-border ' +
  '[&_th]:px-1 [&_td]:px-1 [&_a]:underline [&_hr]:my-2 [&_hr]:border-border dark:[&_hr]:border-border';

export interface AssistantMessageContentProps {
  text: string;
  /** Extra classes (the admin analytics cells restyle links and text size). */
  className?: string;
  /** Open every link, in-app ones included, in a new tab (a table the reader must not leave). */
  newTabLinks?: boolean;
  /**
   * Draw each ```openui program as an interactive answer in the sandboxed frame (ADR 0048). Only the signed-in
   * panel and the admin conversation view set it; everywhere else a program stays a code block.
   */
  interactive?: boolean;
}

/** Assistant reply body: rendered markdown (sanitized), memoized per text — see chatMarkdown.ts. */
export function AssistantMessageContent({ text, className, newTabLinks, interactive }: AssistantMessageContentProps) {
  const segments = useMemo(() => (interactive ? splitAnswer(text) : null), [text, interactive]);

  if (!segments?.some((segment) => segment.kind === 'openui')) return <MarkdownBlock text={text} className={className} newTabLinks={newTabLinks} />;

  return (
    <div>
      {segments.map((segment, i) =>
        segment.kind === 'markdown' ? (
          <MarkdownBlock key={i} text={segment.text} className={className} newTabLinks={newTabLinks} />
        ) : (
          <AssistantAnswerUi key={i} program={segment.program} complete={segment.complete} />
        ),
      )}
    </div>
  );
}

function MarkdownBlock({ text, className, newTabLinks }: { text: string; className?: string; newTabLinks?: boolean }) {
  const html = useMemo(() => renderChatMarkdown(text, { allLinksNewTab: newTabLinks }), [text, newTabLinks]);

  return <div className={className ? `${CHAT_MARKDOWN_CLASS} ${className}` : CHAT_MARKDOWN_CLASS} dangerouslySetInnerHTML={{ __html: html }} />;
}
