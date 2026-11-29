export const STICKY_NOTE_DRAG_MIME = 'application/x-sotai-sticky-color';

/**
 * Pastel palette, Miro-style. Order here is the order the palette renders
 * in (StickyNotePalette.tsx).
 */
export const STICKY_NOTE_COLORS = [
  { id: 'yellow', value: '#fff3a3' },
  { id: 'pink', value: '#ffb3c9' },
  { id: 'blue', value: '#a9ddff' },
  { id: 'green', value: '#b3f0c0' },
  { id: 'violet', value: '#d9c2ff' },
  { id: 'orange', value: '#ffcda3' },
] as const;

export type StickyNoteColorId = (typeof STICKY_NOTE_COLORS)[number]['id'];

