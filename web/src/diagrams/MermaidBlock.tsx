import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { renderAsync } from 'pele/lazy';
import { architectureIcon } from '@shared/diagramIcons';
import { Check, Copy } from 'lucide-react';
import { sanitizeMermaidId } from './mermaidId';
import { isStaleChunkError, tryReloadForStaleChunk } from '../app/stale-chunk';
import './i18n/register';

export interface MermaidBlockProps {
  code: string;
  /** Called whenever this diagram fails to parse/render (e.g. to surface it elsewhere in the UI). */
  onError?: (message: string) => void;
}

type Status = 'loading' | 'ready' | 'error';

/** The page font, so Pele measures labels with the font the SVG shows them in. */
const DIAGRAM_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/**
 * Client-side rendering with Pele (pele.run), a synchronous Mermaid renderer
 * that loads each diagram type on demand. Renders into a plain
 * (React-unmanaged) container via the returned SVG string — React only ever
 * controls this component's own state/classNames, never that container's
 * children, so mixing imperative innerHTML writes with React is safe.
 *
 * Pele colors come from the --pele-* variables in styles.css, so a theme
 * flip needs no re-render.
 *
 * When Pele rejects a diagram, the block shows Pele's own error message
 * (line, column, snippet) above the source.
 */
export function MermaidBlock({ code, onError }: MermaidBlockProps) {
  const { t } = useTranslation('diagrams');
  const rawId = useId();
  const baseId = useMemo(() => sanitizeMermaidId(rawId), [rawId]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderCount = useRef(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const [status, setStatus] = useState<Status>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    // Fresh id per attempt: ids inside the SVG (markers, clip paths) must not
    // collide with another diagram on the page or with a cancelled attempt.
    const renderId = `${baseId}-${++renderCount.current}`;

    (async () => {
      try {
        const { svg } = await renderAsync(code, { idPrefix: renderId, fontFamily: DIAGRAM_FONT, icons: architectureIcon });

        if (cancelled) return;
        const el = containerRef.current;

        if (!el) return;
        el.innerHTML = svg;
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;

        // A lazily-loaded Pele diagram-type chunk gone stale after a
        // deploy throws here, not at import() call sites elsewhere — see
        // app/stale-chunk.ts. tryReloadForStaleChunk reloads the page (once
        // per tab) when that's what happened; if it returns true we're
        // navigating away, so there's nothing left to render.
        if (tryReloadForStaleChunk(err)) return;
        const message = isStaleChunkError(err) ? t('mermaid.staleVersion') : err instanceof Error ? err.message : String(err);
        setErrorMessage(message);
        setStatus('error');
        onErrorRef.current?.(message);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code, baseId]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable/denied — non-critical, ignore silently.
    }
  }

  if (status === 'error') {
    return (
      <div className="my-4 rounded-md border border-danger bg-danger-muted p-3 text-sm text-danger dark:border-danger dark:bg-danger-muted dark:text-danger">
        <div className="mb-1.5 font-medium">{t('mermaid.errorTitle')}</div>
        {/* The raw parse-error message itself is Pele's own (English,
            technical) output, not our UI copy — left untranslated on
            purpose, same as any other library/server error text. */}
        <p className="mb-2 break-words font-mono text-xs opacity-90">{errorMessage}</p>
        <pre className="overflow-x-auto rounded bg-scrim p-2 text-xs dark:bg-accent">
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  return (
    <div className="group relative my-4 min-h-[2.5rem]">
      {status === 'loading' && <div className="p-4 text-center text-xs opacity-50">{t('mermaid.rendering')}</div>}
      <div
        ref={containerRef}
        hidden={status !== 'ready'}
        className="sotai-diagram flex justify-center overflow-x-auto [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full"
      />
      {status === 'ready' && (
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? t('mermaid.copied') : t('mermaid.copySource')}
          title={copied ? t('mermaid.copied') : t('mermaid.copySource')}
          className="absolute right-2 top-2 flex items-center gap-1 rounded border border-border bg-surface px-1.5 py-1 text-xs opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100 dark:border-border dark:bg-surface"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>
      )}
    </div>
  );
}
