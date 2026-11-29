import { type Html } from 'foldkit/html';
import { drawShape, type Shape } from '../../sidebar/page/icons';
import { EDITOR_COLORS, CodeEditor } from './codeEditor';
import { type FileInfo, type Model } from './model';
import { valueOf } from './rules';
import { type H } from './viewTypes';

export const FIELD = 'kit-well h-9 w-full px-3 text-body outline-none placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-50';

export const SECTION = 'rounded-lg border border-border p-4 dark:border-border';

export const CAPTION = 'mb-1 block text-xs font-medium text-muted dark:text-muted';

export const HEADING = 'text-sm font-semibold text-foreground dark:text-foreground';

export const SMALL_CAPS = 'text-xs font-medium uppercase tracking-wide text-muted dark:text-muted';

export const LINK = 'inline-flex items-center gap-1 font-mono text-xs text-accent hover:underline dark:text-accent';

const shape = (...parts: ReadonlyArray<readonly [string, Record<string, string>]>): ReadonlyArray<Shape> => parts;

const SHAPES = {
  externalLink: shape(['path', { d: 'M15 3h6v6' }], ['path', { d: 'M10 14 21 3' }], ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }]),
  fileDown: shape(['path', { d: 'M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z' }],
    ['path', { d: 'M14 2v5a1 1 0 0 0 1 1h5' }], ['path', { d: 'M12 18v-6' }], ['path', { d: 'm9 15 3 3 3-3' }]),
  triangleAlert: shape(['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3' }], ['path', { d: 'M12 9v4' }], ['path', { d: 'M12 17h.01' }]),
} as const;

export const glyph = (h: H, name: keyof typeof SHAPES, className = 'size-3'): Html => drawShape(h, SHAPES[name], className);

/** The warnings the server reports for a stored file. */
export const warnings = (h: H, state: FileInfo | undefined): Html | null => {
  const list = state?.warnings ?? [];

  return list.length === 0 ? null : h.ul([h.Class('mt-1 list-disc space-y-0.5 pl-5 text-xs text-warning dark:text-warning')], list.map(text => h.li([h.Key(text)], [text])));
};

export const fileOf = (model: Model, file: FileInfo['file']): FileInfo | undefined =>
  model.appearance._tag === 'Ready' ? model.appearance.data.files.find(item => item.file === file) : undefined;

/** A code editor box. The editor starts with the text the Model holds and is not rebuilt by a redraw. */
export const codeBox = (h: H, model: Model, config: { file: FileInfo['file']; language: 'css' | 'html'; label: string; placeholder: string; lineNumbers: boolean; className: string }): Html =>
  h.div([
    h.Key(`editor-${config.file}`),
    h.Class(`overflow-hidden rounded-md border border-border focus-within:border-border dark:border-border ${EDITOR_COLORS} ${config.className}`),
    h.OnMount(CodeEditor({ file: config.file, language: config.language, ariaLabel: config.label, placeholder: config.placeholder, lineNumbers: config.lineNumbers, text: valueOf(model, config.file) })),
  ], []);

export const smallButton = (h: H, config: { label: string; onClick: Parameters<H['OnClick']>[0]; disabled?: boolean; ariaLabel?: string; className?: string }, leading: Html | null = null): Html =>
  h.button([
    h.Type('button'), h.Disabled(config.disabled ?? false), h.OnClick(config.onClick), ...(config.ariaLabel ? [h.AriaLabel(config.ariaLabel)] : []),
    h.Class(`inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-foreground hover:bg-surface-muted disabled:opacity-50 dark:border-border dark:text-muted dark:hover:bg-surface-muted ${config.className ?? ''}`),
  ], [...(leading ? [leading] : []), config.label]);
