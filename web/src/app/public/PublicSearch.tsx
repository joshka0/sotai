import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { api } from '../api';
import { useDebouncedValue } from '../hooks';
import { PUBLIC_SITE_QUERY_KEY, publicPageUrl, type PublicSiteRef } from './publicSite';
import '../i18n/register';
import { Kbd } from '../ui/Kbd';
import { SearchField } from '../ui/SearchField';

/** Shorter queries match half the space; the server has nothing useful to say to them either. */
const MIN_QUERY_LENGTH = 2;

export interface PublicSearchProps {
  site: PublicSiteRef;
}

/**
 * Header search of a public site, modelled on the app's own header search (SearchBox + QuickSwitcher):
 * a button that opens a small search dialog with the input and the results under it. The query is a
 * debounced (200 ms) call to the anonymous, space-scoped search route. Ctrl/Cmd+K opens it too.
 * Not the QuickSwitcher itself — that one lives inside AuthProvider and searches across spaces.
 *
 * The dialog is `position: fixed` and carries its own state, so the button is the only thing that takes
 * room in the header, and the query survives the site view moving between the home and a page.
 */
export function PublicSearch({ site }: PublicSearchProps) {
  const { t } = useTranslation('app');
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const trimmed = useDebouncedValue(query.trim(), 200);
  const active = trimmed.length >= MIN_QUERY_LENGTH;

  const { data, isFetching, isError } = useQuery({
    queryKey: [PUBLIC_SITE_QUERY_KEY, site.space, 'search', trimmed],
    queryFn: () => api.searchPublic(site.space, trimmed),
    enabled: open && active,
    staleTime: 30_000,
    retry: false,
  });

  // The box shows what was typed this instant; the results follow the debounced value, so the
  // list under the box may lag a keystroke behind.
  const showResults = query.trim().length >= MIN_QUERY_LENGTH;
  const hits = data?.hits ?? [];
  const current = Math.min(activeIndex, Math.max(hits.length - 1, 0));

  function close() {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
    triggerRef.current?.focus();
  }

  // Ctrl/Cmd+K, like the app's own header search.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    };

    document.addEventListener('keydown', onKey);

    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Keep the keyboard-selected hit in view.
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [current, hits.length]);

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && hits.length > 0) {
      event.preventDefault();
      setActiveIndex(Math.min(current + 1, hits.length - 1));
    } else if (event.key === 'ArrowUp' && hits.length > 0) {
      event.preventDefault();
      setActiveIndex(Math.max(current - 1, 0));
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing && showResults && hits[current]) {
      event.preventDefault();
      void navigate(publicPageUrl(site, hits[current].id));
      close();
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('publicSite.search.label')}
        title={t('publicSite.search.label')}
        aria-haspopup="dialog"
        // The app's own header search pill (header/SearchBox.tsx): a bare 40px icon button below md,
        // the pill with its text and shortcut hint from md up, narrowing a little more on tight headers.
        className="flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-left text-sm text-muted hover:border-border dark:border-border dark:bg-surface dark:hover:border-border max-md:min-h-10 max-md:min-w-10 max-md:shrink-0 max-md:justify-center md:w-full md:min-w-0 md:max-w-[11rem] lg:max-w-[14rem] xl:max-w-[18rem]"
      >
        <Search size={14} className="shrink-0" aria-hidden="true" />
        <span className="hidden min-w-0 flex-1 truncate md:inline">{t('publicSite.search.button')}</span>
        <Kbd mod="K" className="hidden shrink-0 md:inline-flex" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-scrim p-4 pt-[6vh] md:pt-[12vh]"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
          // Escape from anywhere inside: the input or a result link the visitor tabbed to.
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('publicSite.search.label')}
            className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-surface text-foreground shadow-2xl dark:border-border dark:bg-surface dark:text-foreground"
          >
            <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5 dark:border-border">
              <SearchField
                inputRef={inputRef}
                value={query}
                onChange={(next) => {
                  setQuery(next);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder={t('publicSite.search.placeholder')}
                aria-label={t('publicSite.search.label')}
                clearLabel={t('publicSite.search.clear')}
              />
            </div>

            <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1.5" aria-live="polite">
              {!showResults && <p className="px-2.5 py-2 text-sm text-muted">{t('publicSite.search.hint')}</p>}
              {showResults && (
                <>
                  {(isFetching || !active) && hits.length === 0 && (
                    <p className="px-2.5 py-2 text-sm text-muted">{t('publicSite.search.searching')}</p>
                  )}
                  {isError && <p className="px-2.5 py-2 text-sm text-danger dark:text-danger">{t('publicSite.search.failed')}</p>}
                  {active && !isFetching && !isError && hits.length === 0 && (
                    <p className="px-2.5 py-2 text-sm text-muted dark:text-muted">{t('publicSite.search.noResults', { query: trimmed })}</p>
                  )}
                  {hits.length > 0 && (
                    <ul>
                      {hits.map((hit, index) => (
                        <li key={hit.id}>
                          <Link
                            to={publicPageUrl(site, hit.id)}
                            onClick={close}
                            onMouseMove={() => setActiveIndex(index)}
                            data-active={index === current}
                            className={`block rounded-md px-2.5 py-1.5 text-sm text-foreground dark:text-foreground ${
                              index === current ? 'bg-surface-muted dark:bg-surface-muted' : ''
                            }`}
                          >
                            <span className="block truncate">{hit.title}</span>
                            {hit.snippet && <span className="block truncate text-xs text-muted dark:text-muted">{hit.snippet}</span>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
