import { encodeBoardSvgPayload, type BoardExportScene } from '../boardExportPayload';
import { planBoardExportGlyphs } from '../boardExportGlyphs';
import { abortable } from './abortable';
import { deflateBoardScene } from './boardCompression';
import { createExportFontLoader, inlineExportFonts, withExportFonts } from './exportFonts';
import { exportFontInputs, renderedExportFontInputs } from './exportScene';
import { exportTypography } from './exportTypography';

export type BoardExportFormat = 'svg' | 'png';

export async function createBoardExport(scene: BoardExportScene, format: BoardExportFormat, doc: Document, signal: AbortSignal,
  reportMissing?: (characters: readonly string[]) => void): Promise<Blob> {
  if (signal.aborted) throw new DOMException('Board export was cancelled', 'AbortError');
  const fontModule = await abortable(import('./fonts'), signal);
  const inputs = exportFontInputs(scene);
  const initialFonts = await fontModule.loadBoardFonts(inputs, doc, signal);
  const missing = planBoardExportGlyphs(inputs).missing;
  const sanitize = exportTypography([]);
  const preparedInputs = inputs.map(input => ({ ...input, text: sanitize.text(input.fontFamily, input.text) }));
  const loadExportFonts = createExportFontLoader(doc, signal);
  const preliminary = await loadExportFonts(planBoardExportGlyphs(preparedInputs));
  const preliminaryTypography = exportTypography(preliminary);
  const renderedInputs = withExportFonts(doc, preliminary, () => renderedExportFontInputs(scene, doc, preliminaryTypography));
  const renderedFonts = await fontModule.loadBoardFonts(renderedInputs, doc, signal);
  const fonts = [...new Map([...initialFonts, ...renderedFonts].map(font => [font.asset.file, font])).values()];
  const fallbacks = await loadExportFonts(planBoardExportGlyphs(renderedInputs));
  const typography = exportTypography(fallbacks);
  let output: Blob;

  if (format === 'png') {
    const { renderBoardPng } = await abortable(import('./pngExport'), signal);
    output = await renderBoardPng(scene, doc, signal, typography, fallbacks);
  } else {
    const { renderBoardSvg } = await abortable(import('./svgExport'), signal);
    const payload = await abortable(encodeBoardSvgPayload(scene, input => deflateBoardScene(input, signal)), signal);

    if (signal.aborted) throw new DOMException('Board export was cancelled', 'AbortError');
    const css = [fontModule.inlineBoardFonts(fonts), inlineExportFonts(fallbacks)].filter(Boolean).join('\n');
    const svg = withExportFonts(doc, fallbacks, () => renderBoardSvg(scene, css, payload, doc, typography));
    output = new Blob([svg.outerHTML], { type: 'image/svg+xml' });
  }

  if (signal.aborted) throw new DOMException('Board export was cancelled', 'AbortError');
  reportMissing?.(missing);

  return output;
}
