import { useTranslation } from 'react-i18next';
import { Toolbar } from '../app/ui/Toolbar';
import { STICKY_NOTE_COLORS, STICKY_NOTE_DRAG_MIME, type StickyNoteColorId } from './boardStickyPalette';

export interface StickyNotePaletteProps {
  /** Plain click (no drag): insert the note at the centre of the visible viewport — see BoardCanvas.tsx's insertStickyNoteAtViewportCenter. */
  onPick: (colorId: StickyNoteColorId) => void;
}

/**
 * Miro-style palette of colour swatches (owner request) — rendered inside
 * BoardCanvas's own top-right chrome row (chromeRowRef), so it's covered by
 * that row's own measured top/right offset (boardChromeLayout.ts) without any
 * changes to that geometry: it only ever changes the row's rendered width,
 * which the existing measurement already reads live off the DOM rather than
 * assuming.
 *
 * Each swatch is BOTH a native HTML5 drag source (onDragStart) and a plain
 * button (onClick) — a completed drag suppresses the browser's own following
 * click event, so exactly one of the two ever fires per gesture; no manual
 * bookkeeping needed to tell them apart.
 */
export function StickyNotePalette({ onPick }: StickyNotePaletteProps) {
  const { t } = useTranslation('diagrams');

  return (
    <Toolbar
      // A toolbar, not a `group` (BoardModeToggle's role): these buttons each perform an action (insert/drag a
      // note), they are not mutually exclusive states, and BoardCanvas.test.tsx's `modeButtons()` helper greps
      // `[role="group"] button`, so sharing that role would fold these swatches into every mode-toggle assertion.
      aria-label={t('board.stickyNotes.aria')}
      className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-sm backdrop-blur dark:border-border dark:bg-surface"
    >
      {STICKY_NOTE_COLORS.map(({ id, value }) => (
        <button
          key={id}
          type="button"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(STICKY_NOTE_DRAG_MIME, id);
            event.dataTransfer.effectAllowed = 'copy';
          }}
          onClick={() => onPick(id)}
          // The toolbar handles Left and Right itself; stop Up and Down too, or Excalidraw's document listener nudges the selection.
          onKeyDown={(event) => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') event.stopPropagation(); }}
          aria-label={t(`board.stickyNotes.colors.${id}`)}
          title={t(`board.stickyNotes.colors.${id}`)}
          style={{ backgroundColor: value }}
          className="h-5 w-5 shrink-0 rounded-[4px] border border-border shadow-sm transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus dark:border-border"
        />
      ))}
    </Toolbar>
  );
}
