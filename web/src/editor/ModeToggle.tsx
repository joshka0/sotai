import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { EditorMode } from './index';
import { NS } from './i18n';
import { openMenu, type MenuHandle } from './popup-menu';
import { ToggleButtonGroup } from '../app/ui/ToggleButtonGroup';

/**
 * Toggle order, round 22: reading first, then the two editing surfaces in
 * order of how much markup they show.
 */
const MODES: readonly EditorMode[] = ['reading', 'live', 'source'];

/**
 * The phone breakpoint, kept in step with editor.css's `@media (max-width:
 * 767.98px)`. Below it the three-way mode switch collapses to one button — at
 * 375px the segmented control alone is wider than the chrome row, and it was
 * pushing the connection badge and the «add a cover» button off the line.
 */
const COMPACT_QUERY = '(max-width: 767.98px)';

function matchesCompact(): boolean {
  // No matchMedia (jsdom, SSR) means desktop: the segmented control is the
  // richer control, and it is the one every non-phone visit should get.
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;

  return window.matchMedia(COMPACT_QUERY).matches;
}

/** Live, so rotating a phone swaps the control without a reload. */
function useCompactChrome(): boolean {
  const [compact, setCompact] = useState(matchesCompact);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(COMPACT_QUERY);
    const sync = () => setCompact(query.matches);
    sync();
    query.addEventListener('change', sync);

    return () => query.removeEventListener('change', sync);
  }, []);

  return compact;
}

export function ModeToggle({ mode, onSelect }: { mode: EditorMode; onSelect: (mode: EditorMode) => void }) {
  const { t } = useTranslation(NS);
  const compact = useCompactChrome();

  if (compact) return <ModeMenu mode={mode} onSelect={onSelect} />;

  return (
    <ToggleButtonGroup
      className="sotai-editor__modes"
      aria-label={t('mode.aria')}
      value={mode}
      onChange={onSelect}
      options={MODES.map((option) => ({ value: option, label: t(`mode.${option}`), title: t(`mode.${option}Title`) }))}
    />
  );
}

/**
 * The phone form of the switch: one button naming the current mode, opening the
 * three as a menu. The menu itself is the editor's existing plain-DOM dropdown
 * (popup-menu.ts) — it already renders into `<body>` as `position: fixed`, so a
 * chrome row that clips its own overflow cannot clip it, and it already carries
 * the `selected` marker this needs for the current mode.
 */
function ModeMenu({ mode, onSelect }: { mode: EditorMode; onSelect: (mode: EditorMode) => void }) {
  const { t } = useTranslation(NS);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<MenuHandle | null>(null);
  const liveRef = useRef(true);
  /** Set when the press that just dismissed the menu landed on this button. */
  const dismissedRef = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    liveRef.current = true;

    return () => {
      liveRef.current = false;
      menuRef.current?.close();
    };
  }, []);

  /**
   * Watches every press for one question: is this one landing on the button
   * while the menu is open? Capture phase on `window`, so it runs before
   * popup-menu's own document-level dismissal and can still see the menu as
   * open — by the time the resulting `click` reaches `toggle`, the menu is
   * already gone and nothing else could tell the two cases apart.
   *
   * Registered for the life of the component rather than per-menu so it also
   * *clears* the flag: a press that never became a click (the pointer dragged
   * off the button) must not swallow the next tap.
   */
  useEffect(() => {
    const onPress = (event: MouseEvent) => {
      dismissedRef.current =
        menuRef.current !== null && buttonRef.current?.contains(event.target as Node) === true;
    };

    window.addEventListener('mousedown', onPress, true);

    return () => window.removeEventListener('mousedown', onPress, true);
  }, []);

  const toggle = () => {
    // The press that got here already dismissed the menu. Closed is where it
    // should stay: without this it would blink shut and straight back open, and
    // there would be no way to dismiss it from the button at all.
    if (dismissedRef.current) {
      dismissedRef.current = false;

      return;
    }

    // Keyboard activation (Enter/Space) sends no mousedown, so the menu is
    // still open here and this is what closes it.
    if (menuRef.current) {
      menuRef.current.close();

      return;
    }

    const anchor = buttonRef.current;

    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();

    setOpen(true);
    menuRef.current = openMenu({
      x: rect.left,
      y: rect.bottom + 4,
      ariaLabel: t('mode.aria'),
      items: MODES.map((option) => ({
        label: t(`mode.${option}`),
        selected: option === mode,
        onSelect: () => onSelect(option),
      })),
      onClose: () => {
        menuRef.current = null;

        // Unmount closes the menu too; don't set state on the way out.
        if (liveRef.current) setOpen(false);
      },
    });
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className="sotai-editor__mode-menu"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={t('mode.pick', { mode: t(`mode.${mode}`) })}
      title={t(`mode.${mode}Title`)}
      onClick={toggle}
    >
      <span className="sotai-editor__mode-current">{t(`mode.${mode}`)}</span>
      <svg
        className="sotai-editor__mode-caret"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
  );
}
