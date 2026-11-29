// @vitest-environment jsdom
/**
 * The sticky note palette is a kit Toolbar (HeroUI): one tab stop, arrow keys between the colour swatches. Each
 * swatch is both a button (insert at the centre) and a native drag source (drop where wanted).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { StickyNotePalette } from './StickyNotePalette';
import { STICKY_NOTE_DRAG_MIME } from './boardStickyPalette';
import './i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

const NAMES = ['Yellow', 'Pink', 'Blue', 'Green', 'Violet', 'Orange'].map((c) => `${c} sticky note`);

const swatch = (name: string) => screen.getByRole('button', { name });

function renderPalette(onPick = vi.fn()) {
  render(
    <>
      <button type="button">Before</button>
      <StickyNotePalette onPick={onPick} />
      <button type="button">After</button>
    </>,
  );

  return onPick;
}

describe('StickyNotePalette', () => {
  it('is a toolbar named "Sticky notes" with one named button per colour', () => {
    renderPalette();

    const toolbar = screen.getByRole('toolbar', { name: 'Sticky notes' });
    expect(Array.from(toolbar.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'))).toEqual(NAMES);
    expect(Array.from(toolbar.querySelectorAll('button')).map((b) => b.getAttribute('title'))).toEqual(NAMES);
    expect(screen.getAllByRole('toolbar')).toHaveLength(1);
  });

  it('is one tab stop: Tab enters on the first swatch, arrows move between swatches, Tab leaves, Shift+Tab comes back to the swatch it left', async () => {
    renderPalette();
    swatch('Before').focus();

    await userEvent.tab();
    expect(document.activeElement).toBe(swatch('Yellow sticky note'));

    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(swatch('Blue sticky note'));
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(swatch('Pink sticky note'));

    await userEvent.tab();
    expect(document.activeElement).toBe(swatch('After'));

    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(swatch('Pink sticky note'));

    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(swatch('Before'));
  });

  it('stops at the ends: ArrowRight on the last swatch and ArrowLeft on the first stay put', async () => {
    renderPalette();
    swatch('Orange sticky note').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(swatch('Orange sticky note'));

    swatch('Yellow sticky note').focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(swatch('Yellow sticky note'));
  });

  it('picks the colour on click, Enter and Space', async () => {
    const onPick = renderPalette();

    await userEvent.click(swatch('Green sticky note'));
    swatch('Violet sticky note').focus();
    await userEvent.keyboard('{Enter}');
    swatch('Pink sticky note').focus();
    await userEvent.keyboard(' ');

    expect(onPick.mock.calls.map(([id]) => id)).toEqual(['green', 'violet', 'pink']);
  });

  async function keysSeenByBoard(keys: string) {
    renderPalette();
    const boardKeys = vi.fn();
    document.addEventListener('keydown', boardKeys); // Excalidraw listens on the document and nudges the selected note on an arrow key
    swatch('Yellow sticky note').focus();

    try {
      await userEvent.keyboard(keys);
    } finally {
      document.removeEventListener('keydown', boardKeys);
    }

    return boardKeys.mock.calls.map(([event]) => (event as KeyboardEvent).key);
  }

  it('ArrowLeft and ArrowRight on a swatch do not reach the board behind the palette', async () => {
    expect(await keysSeenByBoard('{ArrowRight}{ArrowLeft}')).toEqual([]);
  });

  it('ArrowUp and ArrowDown on a swatch do not reach the board behind the palette either', async () => {
    expect(await keysSeenByBoard('{ArrowDown}{ArrowUp}')).toEqual([]);
  });

  it('starts a native drag carrying the colour id as a copy, without picking it', () => {
    const onPick = renderPalette();
    const dataTransfer = { setData: vi.fn(), effectAllowed: 'uninitialized' };

    fireEvent.dragStart(swatch('Blue sticky note'), { dataTransfer });

    expect(swatch('Blue sticky note').getAttribute('draggable')).toBe('true');
    expect(dataTransfer.setData).toHaveBeenCalledExactlyOnceWith(STICKY_NOTE_DRAG_MIME, 'blue');
    expect(dataTransfer.effectAllowed).toBe('copy');
    expect(onPick).not.toHaveBeenCalled();
  });
});
