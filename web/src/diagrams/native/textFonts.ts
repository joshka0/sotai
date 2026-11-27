import '@excalidraw/element';
import { DEFAULT_FONT_FAMILY } from '@excalidraw/common';
import { abortable } from './abortable';

export async function loadBoardTextFonts(text: string, doc: Document, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  const { loadBoardFonts } = await abortable(import('./fonts'), signal);
  await loadBoardFonts([{ fontFamily: DEFAULT_FONT_FAMILY, text }], doc, signal);
}
