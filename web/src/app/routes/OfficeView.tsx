import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OfficeFormat } from '@shared/contracts';
import { api } from '../api';
import '../i18n/register';

export interface OfficeViewProps {
  pageId: string;
  title: string;
  /** docx/xlsx/pptx — derived by the caller from the page's path (shared/contracts.ts's officeFormat). */
  format: OfficeFormat;
  /** The page's updatedAt. A replaced file has a new one: the viewer reloads the bytes (and shows the new version) instead of keeping the old render. */
  version?: string;
  /** Where the bytes are served from, when that is not the session route (the public site: `/files/<space>/<path>`). Defaults to GET /api/pages/:id/file. */
  src?: string;
}

type ViewState = 'loading' | 'ready' | 'error';

/** The subset of @silurus/ooxml's three viewer classes this component actually calls. */
interface DestroyableViewer {
  load(source: ArrayBuffer): Promise<void>;
  destroy(): void;
}

/**
 * Read-only docx/xlsx/pptx page view — @silurus/ooxml's client-side Rust/WASM
 * + Canvas 2D viewer, no server-side conversion, no LibreOffice, no iframe to
 * a third party (owner's pick). Mirrors PdfView's shell: no editor, no
 * live-edit toggle, no outline/notes panel — «open in a new tab» / «download»
 * live in the page header (Header.tsx, `fileActions` prop) exactly like a
 * pdf's.
 *
 * The library is lazy-loaded: `import('@silurus/ooxml/docx' | '/xlsx' |
 * '/pptx')` runs inside this effect, never at module scope, and only the ONE
 * format entry this page actually needs is fetched — it is Rust/WASM and
 * must never land in the main bundle (verify with the build output: each
 * entry becomes its own chunk).
 *
 * The container <div> is always mounted at full size (never toggled via
 * `hidden`/unmounted while loading) — the scroll viewers measure their
 * container's box to fit width, and a zero-size hidden element at `load()`
 * time would wreck that fit. Loading/error states are absolutely-positioned
 * overlays on top of it instead.
 */
export function OfficeView({ pageId, title, format, version, src }: OfficeViewProps) {
  const { t } = useTranslation('app');
  const containerRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<ViewState>('loading');

  useEffect(() => {
    let cancelled = false;
    let viewer: DestroyableViewer | undefined;
    setState('loading');

    (async () => {
      try {
        const url = src ?? api.pageFileUrl(pageId, false, version);
        const res = await fetch(url, { credentials: 'include', cache: 'no-store' });

        if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
        const bytes = await res.arrayBuffer();
        const container = containerRef.current;

        if (cancelled || !container) return;

        // One dynamic import per format — see the module doc above for why
        // this must stay inside the effect. Each branch awaits its own
        // `import()`, so only the format actually being viewed is fetched.
        if (format === 'docx') {
          const { DocxScrollViewer } = await import('@silurus/ooxml/docx');

          if (cancelled || !containerRef.current) return;
          viewer = new DocxScrollViewer(containerRef.current, { enableTextSelection: true, background: 'transparent' });
        } else if (format === 'xlsx') {
          const { XlsxViewer } = await import('@silurus/ooxml/xlsx');

          if (cancelled || !containerRef.current) return;
          viewer = new XlsxViewer(containerRef.current);
        } else {
          const { PptxScrollViewer } = await import('@silurus/ooxml/pptx');

          if (cancelled || !containerRef.current) return;
          viewer = new PptxScrollViewer(containerRef.current, { enableTextSelection: true, background: 'transparent' });
        }

        await viewer.load(bytes);

        if (!cancelled) setState('ready');
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(`[office] failed to render page ${pageId}:`, err);

        if (!cancelled) setState('error');
      }
    })();

    return () => {
      cancelled = true;
      viewer?.destroy();
    };
    // `title` deliberately excluded — it never affects what gets rendered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId, format, version, src]);

  return (
    <div className="relative h-full bg-surface-muted dark:bg-background">
      {state === 'loading' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-surface-muted text-sm text-muted dark:bg-background">
          {t('routes.office.loading')}
        </div>
      )}
      {state === 'error' && (
        // A document this library can't render must never look like a broken
        // page (owner's rule) — a clear message plus the download link, same
        // "at least you can still get the file" fallback a pdf's file
        // actions already offer.
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-surface-muted p-8 text-center text-sm text-muted dark:bg-background dark:text-muted">
          <p>{t('routes.office.renderFailed')}</p>
          <a
            href={src ?? api.pageFileUrl(pageId, true)}
            className="rounded-md border border-border px-3 py-1.5 text-foreground hover:bg-surface-muted dark:border-border dark:text-foreground dark:hover:bg-surface-muted"
          >
            {t('routes.pdf.download')}
          </a>
        </div>
      )}
      <div ref={containerRef} className="h-full w-full" aria-label={title} />
    </div>
  );
}
