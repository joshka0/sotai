import { CodeMirrorHost } from './CodeMirrorHost';
import { useEditorMode } from './mode';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { trackEdit } from '../analytics';
import { api } from '../app/api';
import { useConnectivity } from '../app/offline/reactConnectivity';
import { usePagePresence, usePublishPagePresence } from '../app/presence';
import { Markdown } from '../markdown';
import {
  useCollabSession,
  useConnectionStatus,
  useDocumentText,
  usePeerCount,
  useSynced,
  type ConnectionStatus,
} from './collab';
import { useEmojiFavorites } from '../emoji';
import type { EditorServices } from './editor-services';
import { NS } from './i18n';
import { MermaidModal, useMermaidModal } from './mermaid-modal';
import { PanelToggle } from './EditorChromeControls';
import { childPageDir } from './paths';
import { TaskTitleModal, useTaskTitleModal } from './task-title-modal';
import { useSlashFromReading } from './slash-from-reading';
import { createChildPageService } from './child-page-service';
import './editor-chrome.css';
import './editor-toolbar.css';
import './editor.css';
import '../markdown/status.css';
import { useLiveDocPublisher } from './live-doc-publisher';
import { captureViewport, restoreViewport, type ViewportSnapshot } from './viewport';
import { useReadingAttachments } from './ReadingAttachments';
import { ConnectionBadge } from './connection-badge';
import { useReportedCommentAnchors } from './use-comment-anchors';
import type { PageEditorComments } from './comment-anchors';
import { ReadingCommentAction } from './ReadingCommentAction';
import { ReadingCommentMarks } from './ReadingCommentMarks';
import { ModeToggle } from './ModeToggle';

/**
 * Round 19: the outline panel (app/outline/OutlinePanel.tsx) scrolls the editor
 * in source/live mode through these. `scrollToHeading(view, slug)` is the plain
 * form; `scrollActiveEditorToHeading(slug)` finds the mounted view itself, which
 * is what a component outside this zone actually has to work with.
 *
 * `scrollToOffset`/`scrollActiveEditorToOffset` are the same pair keyed by a
 * raw markdown offset instead of a heading slug — what the outline panel's
 * "Notes" section (markdown/notes.ts's NoteEntry.pos) needs, since a note
 * entry has no slug of its own.
 */
export {
  scrollToHeading,
  scrollActiveEditorToHeading,
  scrollToOffset,
  scrollActiveEditorToOffset,
  mountedEditorView,
} from './scroll-to-heading';

export interface PageEditorProps {
  pageId: string;
  space: string;
  /** Page path relative to the space root, e.g. "architecture/data-flow.md". */
  pagePath: string;
  /** Display title used to repair a legacy page whose structural H1 was erased. */
  title?: string;
  /** Absolute ws URL base for collab, e.g. ws://localhost:4871/collab */
  collabUrl: string;
  /** Extra query parameters for the collab socket (share links: { share: token }). */
  collabParams?: Record<string, string>;
  /**
   * Share-link token when the reader/editor is an anonymous guest (round 8).
   *
   * collabParams already carried it for the WEBSOCKET, but everything else
   * this component renders needs it too: reading mode hands it to <Markdown>
   * (which appends ?share= to /files URLs and skips the session-only
   * mentionable fetch), and live mode passes it into the live-preview context
   * so inline images resolve through the same guest-visible route. Without it
   * an edit share link showed a broken image in reading and an empty one in
   * live, plus a 401 in the console.
   */
  shareToken?: string;
  readOnly?: boolean;
  /**
   * Starting mode for the very first visit, before a choice is stored.
   *
   * Round 21 made that 'reading': a page is read far more often than it is
   * written, and landing in an editor made every visit look like an edit
   * session. Since 17.09 it applies to EVERY page open, not just the first
   * visit: the mode a reader picks is no longer remembered across pages (see
   * the reset effect below), so a shared link always lands in reading.
   */
  defaultMode?: EditorMode;
  /**
   * Optional left-aligned content for the chrome row (page icon / add-cover
   * controls when the page has no cover — see PageContent.tsx). Keeps the
   * meta strip and the mode toggle on one compact line.
   */
  chromeStart?: ReactNode;
  /**
   * First item of the chrome row in EVERY mode (chromeStart is hidden in
   * reading), lined up with the left edge of the text column. The page's
   * "Properties (N)" toggle lives here.
   */
  chromeLead?: ReactNode | ((mode: EditorMode) => ReactNode);
  /**
   * Rendered between the chrome row and the content, aligned like the text column (the open properties).
   * A function gets the current mode: the properties are read-only in reading mode.
   */
  belowChrome?: ReactNode | ((mode: EditorMode) => ReactNode);
  /**
   * The page's comment threads (app/comments/): drawn as marks in Live and Source
   * mode, and offered as the "Comment" action on a selection. `onResolved` reports,
   * in every mode, where each thread points to now (null: detached).
   */
  comments?: PageEditorComments;
}

export type EditorMode = 'source' | 'live' | 'reading';



/**
 * The page editor: a CodeMirror 6 view over a Yjs `Y.Text` named "content".
 *
 * All persistence happens through the collab connection — this component never
 * PUTs the markdown to the REST API.
 */
export function PageEditor({
  pageId,
  space,
  pagePath,
  title,
  collabUrl,
  collabParams,
  shareToken,
  readOnly,
  defaultMode = 'reading',
  chromeStart,
  chromeLead,
  belowChrome,
  comments,
}: PageEditorProps) {
  const { t } = useTranslation(NS);
  const [mode, setChosenMode] = useEditorMode(pageId, readOnly, defaultMode);
  const rootRef = useRef<HTMLDivElement>(null);
  const proseRef = useRef<HTMLDivElement>(null);
  const readingRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<ViewportSnapshot | null>(null);

  // `space` is only what an edit made while the socket is down is filed under
  // in the unsynced-pages list (offline mode) — it never rebuilds the session.
  const session = useCollabSession(pageId, collabUrl, collabParams, space);
  const status = useConnectionStatus(session);
  const synced = useSynced(session);
  const peers = usePeerCount(session);
  // A server page with nothing of it on this device, and no connection to
  // fetch it over: there is no document to show (offline mode, 29.09.2026).
  // A page created offline, or one with a local copy, has text and is not
  // this case; neither is a page that simply has not synced YET while online.
  const connectivity = useConnectivity();
  const unavailableOffline = connectivity === 'offline' && !synced && (!session || session.ytext.length === 0);
  // Round (page presence): reading mode still opens a collab session (see
  // useCollabSession above), so a reader is counted here too, not just an
  // editor — published up to Header via Shell's channel (app/presence.ts).
  const presencePeople = usePagePresence(session?.provider.awareness ?? null, session?.user ?? null);
  usePublishPagePresence(presencePeople);

  useLiveDocPublisher(pageId, session);
  useReportedCommentAnchors(session, comments, synced);
  // Optional analytics: that this page was edited (once per page), never what was typed.
  useEffect(() => {
    if (!session || readOnly) return;

    const onEdit = (_event: unknown, tr: { local: boolean; origin: unknown }) => {
      if (tr.local && tr.origin !== 'sotai-title-repair') trackEdit('doc', pageId, space);
    };

    session.ytext.observe(onEdit);

    return () => session.ytext.unobserve(onEdit);
  }, [session, pageId, space, readOnly]);
  const markdown = useDocumentText(session, mode === 'reading');
  const mermaid = useMermaidModal();
  const taskTitle = useTaskTitleModal();
  const queryClient = useQueryClient();

  // A stable memo, so the view is never rebuilt for this. `createChildPage`
  // backs paste-chooser.ts's "insert as a link" branch — it never touches
  // app/api.ts, only the existing createPage/updatePage it already exports.
  const services = useMemo<EditorServices>(
    () => ({
      ...mermaid.services,
      ...taskTitle.services,
      createChildPage: createChildPageService(space, pagePath, queryClient),
    }),
    [mermaid.services, taskTitle.services, space, pagePath, queryClient],
  );

  // The shared favourites hook is React-bound; the editor's plain-DOM emoji
  // surfaces read them from a facet instead.
  // A share-link guest has no session, so GET /api/me/stars just 401s (twice,
  // via react-query's retry). Emoji favourites are per-user by definition —
  // there is nothing for an anonymous editor to load.
  const { favorites } = useEmojiFavorites(undefined, { enabled: !shareToken });

  const selectMode = (next: EditorMode) => {
    viewportRef.current = captureViewport(rootRef.current);
    setChosenMode(next);
  };

  const reading = useReadingAttachments(!readOnly && !shareToken, pageId, () => selectMode('live'));
  const [slashPending, setSlashPending] = useState(false);
  useSlashFromReading(mode === 'reading' && !readOnly && !shareToken, readingRef, () => {
    setSlashPending(true);
    selectMode('live');
  });
  const slashStarted = useCallback(() => setSlashPending(false), []);
  // Back in Reading with the menu never opened (the page was still connecting): it must not open on the next visit to Live edit.
  useEffect(() => {
    if (mode === 'reading') setSlashPending(false);
  }, [mode]);

  useLayoutEffect(() => {
    const snapshot = viewportRef.current;
    viewportRef.current = null;

    if (!snapshot) return;
    const restore = () => restoreViewport(snapshot);
    restore();
    let second = 0;

    const first = requestAnimationFrame(() => {
      restore();
      second = requestAnimationFrame(restore);
    });

    return () => {
      cancelAnimationFrame(first);

      if (second) cancelAnimationFrame(second);
    };
  }, [mode]);

  const lead = typeof chromeLead === 'function' ? chromeLead(mode) : chromeLead;

  return (
    <div className="sotai-editor" data-mode={mode} ref={rootRef}>
      <div className="sotai-editor__chrome">
        {lead != null && <div className="sotai-editor__chrome-lead">{lead}</div>}
        {/* Round 22: the chrome-start slot is the page icon and the "add a
            cover" button — authoring controls. Reading mode drops them
            entirely rather than showing them disabled: there is nothing to
            author there, and with the default mode now 'reading' this is the
            row most visits see. */}
        {mode !== 'reading' && chromeStart != null && (
          <div className="sotai-editor__chrome-start">{chromeStart}</div>
        )}
        <ConnectionBadge status={status} peers={peers} editing={mode !== 'reading'} />
        {readOnly ? (
          <span className="sotai-editor__readonly">{t('readonly')}</span>
        ) : (
          <>
            {/* Round 27: only where there is a panel to show. Reading mode
                mounts no CodeMirror view at all, so a toggle for the command
                strip there would point at nothing — and the row's tightest
                layout (a phone) gets the width back instead. */}
            {mode !== 'reading' && <PanelToggle />}
            <ModeToggle mode={mode} onSelect={selectMode} />
          </>
        )}
      </div>

      {typeof belowChrome === 'function' ? belowChrome(mode) : belowChrome}

      {mode === 'reading' ? (
        <div className="sotai-editor__reading" aria-busy={!synced} ref={readingRef} {...reading.surface}>
          {reading.prompt}
          <div ref={proseRef} className="sotai-editor__prose relative">
            {comments && <ReadingCommentAction container={proseRef} session={session} comments={comments} />}
            {comments && <ReadingCommentMarks container={proseRef} session={session} comments={comments} synced={synced} />}
            {synced || markdown ? (
              <Markdown
                markdown={markdown}
                space={space}
                pagePath={pagePath}
                pageId={pageId}
                shareToken={shareToken}
                canCreate={!readOnly && !shareToken}
                onCreatePage={({ parentPath, title, fileStem }) => api.createPage({ space, parentPath, title, kind: 'doc', fileStem })}
              />
            ) : (
              <p className="sotai-editor__hint">{t(unavailableOffline ? 'unavailableOffline' : 'loadingPage')}</p>
            )}
          </div>
        </div>
      ) : unavailableOffline ? (
        // Not an empty editor: an empty page one can type into would read as
        // «the page is empty», and what is typed there would land on top of
        // the real text when the connection returns.
        <p className="sotai-editor__hint">{t('unavailableOffline')}</p>
      ) : session ? (
        <CodeMirrorHost
          key={session.doc.guid}
          session={session}
          live={mode === 'live'}
          space={space}
          pagePath={pagePath}
          pageId={pageId}
          title={title}
          canRepairTitle={synced}
          guardTitle
          shareToken={shareToken}
          services={services}
          emojiFavourites={favorites}
          attachFiles={reading.forEditor}
          onAttachFilesTaken={reading.taken}
          startSlash={slashPending}
          onSlashStarted={slashStarted}
          comments={comments}
        />
      ) : (
        <p className="sotai-editor__hint">{t('connecting')}</p>
      )}

      {mermaid.request ? <MermaidModal request={mermaid.request} onClose={mermaid.close} /> : null}
      {taskTitle.request ? <TaskTitleModal request={taskTitle.request} onClose={taskTitle.close} /> : null}
    </div>
  );
}
