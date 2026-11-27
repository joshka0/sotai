import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { yUndoManagerKeymap } from 'y-codemirror.next';
import { attachmentLookupFromLinks, cachedPageLinks, fetchPageLinks } from '../markdown/wikilinks';
import type { CollabSession } from './collab';
import { sotaiCollab } from './collab-sync';
import { editorServicesFacet, type EditorServices } from './editor-services';
import { emojiFavouritesFacet } from './emoji-complete';
import { i18nReload } from './i18n-reload';
import { livePreview, livePreviewConfig } from './live-preview';
import { markdownEditorExtensions } from './markdown-setup';
import { mentions } from './mentions';
import { linkPreview } from './link-preview';
import { copyMarkdown } from './copy-markdown';
import { markdownPasteChooser } from './paste-chooser';
import { pasteFrontMatter } from './paste-front-matter';
import { clearMountedEditorView, setMountedEditorView } from './scroll-to-heading';
import { assetUploads } from './uploads';
import { attachFiles as startAttachments, uploadAsset } from './attachments';
import { withSessionWork } from '../app/offline/sessionWork';
import { typeSlashAtEnd } from './slash-from-reading';
import { attachRemotePresenceExpiry } from './remote-presence';
import { ensureProtectedPageTitle, protectPageTitle, selectTitleOnDoubleClick } from './protected-title';
import { commentAnchors, commentsFacet, type CommentsConfig } from './comment-anchors';

interface HostProps {
  session: CollabSession;
  live: boolean;
  space: string;
  pagePath: string;
  pageId: string;
  title?: string;
  canRepairTitle: boolean;
  /** Include the H1 guard (protectPageTitle); off in a light-footprint space. */
  guardTitle: boolean;
  shareToken?: string;
  services: EditorServices;
  emojiFavourites: readonly string[];
  /** Files chosen in Reading mode; inserted once at the end of the body, then `onAttachFilesTaken` runs. */
  attachFiles?: readonly File[];
  onAttachFilesTaken?: () => void;
  /** «/» typed in Reading: the insert menu opens at the end of the page once, then `onSlashStarted` runs. */
  startSlash?: boolean;
  onSlashStarted?: () => void;
  /** The page's comment threads and what to do with a click or a new thread; absent where the page has no comments (a share link). */
  comments?: CommentsConfig;
}

/**
 * Owns the CodeMirror view. The view is created once per collab session; mode
 * and page-context changes are applied by reconfiguring a compartment so the
 * caret and scroll position survive a source/live switch.
 */
export function CodeMirrorHost({ session, live, space, pagePath, pageId, title, canRepairTitle, guardTitle, shareToken, services, emojiFavourites, attachFiles, onAttachFilesTaken, startSlash, onSlashStarted, comments }: HostProps) {
  const queryClient = useQueryClient();
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const modeCompartment = useMemo(() => new Compartment(), []);
  const emojiCompartment = useMemo(() => new Compartment(), []);
  const servicesCompartment = useMemo(() => new Compartment(), []);
  const commentsCompartment = useMemo(() => new Compartment(), []);

  useLayoutEffect(() => () => {
    const view = viewRef.current;
    const focused = view?.dom.ownerDocument.activeElement;

    if (view && focused instanceof HTMLElement && view.dom.contains(focused)) focused.blur();
  }, [session, servicesCompartment, commentsCompartment, modeCompartment, emojiCompartment, guardTitle, queryClient]);

  useEffect(() => {
    const parent = hostRef.current;

    if (!parent) return;

    const view = new EditorView({
      state: EditorState.create({
        // The Yjs binding takes over from here; seed with what the doc holds now.
        doc: session.ytext.toString(),
        extensions: [
          markdownEditorExtensions(),
          livePreview,
          // Must run before assetUploads(): domEventHandlers tries `paste`
          // handlers in this order and stops at the first `true`. The front matter comes off first:
          // a page copied with it is a document to the chooser, whatever its block says.
          pasteFrontMatter(),
          markdownPasteChooser(),
          assetUploads((space, pageId, file, signal) => withSessionWork(queryClient, workSignal =>
            uploadAsset(space, pageId, file, AbortSignal.any([signal, workSignal])))),
          // Live edit copy/cut: markdown (with the folded markers) + rendered HTML.
          copyMarkdown,
          i18nReload,
          linkPreview(),
          mentions(),
          guardTitle ? protectPageTitle() : [],
          selectTitleOnDoubleClick(),
          servicesCompartment.of(editorServicesFacet.of(services)),
          commentAnchors,
          commentsCompartment.of([]),
          // Reconfigured below whenever mode or page context changes.
          modeCompartment.of(livePreviewConfig(false, { space: '', pagePath: '', pageId: '' })),
          emojiCompartment.of(emojiFavouritesFacet.of(emojiFavourites)),
          keymap.of(yUndoManagerKeymap),
          // Not y-codemirror's own yCollab: its sync plugin is switched off for
          // good by the first exception, and the editor then keeps taking text
          // that never reaches the document (collab-sync.ts).
          sotaiCollab(session.ytext, session.provider.awareness, { undoManager: session.undoManager }),
        ],
      }),
      parent,
    });

    viewRef.current = view;
    setMountedEditorView(view);
    const detachRemotePresence = attachRemotePresenceExpiry(view.dom, session.provider.awareness);

    // Take focus only when the user isn't typing somewhere else (e.g. the search box).
    if (!document.activeElement || document.activeElement === document.body) view.focus();

    return () => {
      detachRemotePresence();
      viewRef.current = null;
      clearMountedEditorView(view);
      view.destroy();
    };
  }, [session, servicesCompartment, commentsCompartment, modeCompartment, emojiCompartment, guardTitle, queryClient]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: servicesCompartment.reconfigure(editorServicesFacet.of(services)) });
  }, [services, servicesCompartment]);

  // `session` is a dependency because a fresh view starts without the config.
  useEffect(() => {
    viewRef.current?.dispatch({ effects: commentsCompartment.reconfigure(comments ? commentsFacet.of(comments) : []) });
  }, [session, comments, commentsCompartment]);

  // The H1 IS the title: after the user edits it, the server re-indexes the
  // page (and may auto-rename its slug) on the ~800ms collab flush. Nothing
  // else tells the sidebar tree, breadcrumbs or document.title about it, so
  // nudge the react-query caches a little after the flush — twice, in case
  // the first refetch lands before the flush + rescan finished.
  useEffect(() => {
    if (!pageId) return;
    let lastH1 = session.ytext.toString().split('\n', 1)[0];
    const timers: ReturnType<typeof setTimeout>[] = [];

    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['page', pageId] });
      queryClient.invalidateQueries({ queryKey: ['tree', space] });
    };

    const onChange = () => {
      const h1 = session.ytext.toString().split('\n', 1)[0];

      if (h1 === lastH1) return;
      lastH1 = h1;

      for (const t of timers.splice(0)) clearTimeout(t);
      timers.push(setTimeout(refresh, 2000), setTimeout(refresh, 6000));
    };

    session.ytext.observe(onChange);

    return () => {
      session.ytext.unobserve(onChange);

      for (const t of timers.splice(0)) clearTimeout(t);
    };
  }, [session, pageId, space, queryClient]);

  useEffect(() => {
    if (!canRepairTitle || !title) return;
    const current = session.ytext.toString();
    const repaired = ensureProtectedPageTitle(current, title);

    if (repaired === current) return;
    session.doc.transact(() => {
      session.ytext.delete(0, session.ytext.length);
      session.ytext.insert(0, repaired);
    }, 'sotai-title-repair');
  }, [session, title, canRepairTitle]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: emojiCompartment.reconfigure(emojiFavouritesFacet.of(emojiFavourites)),
    });
  }, [emojiFavourites, emojiCompartment]);

  // Images the index resolved by name (`![](x.png)` -> `Attachments/x.png`): the page's typed links, asked once per page
  // (a share link asks its own route, which answers with file links only).
  const [attachment, setAttachment] = useState<((src: string) => string | undefined) | undefined>(undefined);
  useEffect(() => {
    setAttachment(undefined);

    if (!pageId) return;
    let cancelled = false;
    const known = cachedPageLinks(pageId, undefined, shareToken);

    if (known) setAttachment(() => attachmentLookupFromLinks(known));
    fetchPageLinks(pageId, undefined, shareToken).then(
      (links) => {
        if (!cancelled) setAttachment(() => attachmentLookupFromLinks(links));
      },
      () => undefined,
    );

    return () => {
      cancelled = true;
    };
  }, [pageId, shareToken]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: modeCompartment.reconfigure(livePreviewConfig(live, { space, pagePath, pageId, shareToken, attachment })),
    });
    // `session` is a dependency because a fresh view starts in source mode.
  }, [session, live, space, pagePath, pageId, shareToken, attachment, modeCompartment]);

  // After the page context above is configured: the upload needs this page's id.
  useEffect(() => {
    const view = viewRef.current;

    if (!view || !attachFiles?.length) return;
    onAttachFilesTaken?.();
    void startAttachments(view, attachFiles, view.state.doc.length);
  }, [attachFiles, onAttachFilesTaken]);

  useEffect(() => {
    const view = viewRef.current;

    if (!view || !startSlash) return;
    onSlashStarted?.();
    typeSlashAtEnd(view);
  }, [startSlash, onSlashStarted]);

  return <div className="sotai-editor__surface" ref={hostRef} />;
}

