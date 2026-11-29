import { type Html, type HtmlBuilder } from 'foldkit/html';
import { type Message } from './message';

// Paths from the installed lucide-react icons (ISC).
const paths = {
  back: ['m12 19-7-7 7-7', 'M19 12H5'],
  previous: ['m15 18-6-6 6-6'],
  next: ['m9 18 6-6-6-6'],
  restore: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
  delete: ['M10 11v6', 'M14 11v6', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M3 6h18', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
  close: ['M18 6 6 18', 'm6 6 12 12'],
} as const;

export const icon = (h: HtmlBuilder<Message>, name: keyof typeof paths, size: number, className = ''): Html =>
  h.svg([
    h.Width(String(size)), h.Height(String(size)), h.ViewBox('0 0 24 24'), h.Fill('none'),
    h.Stroke('currentColor'), h.StrokeWidth('2'), h.StrokeLinecap('round'), h.StrokeLinejoin('round'),
    h.Class(className), h.AriaHidden(true),
  ], paths[name].map(d => h.path([h.D(d)], [])));
