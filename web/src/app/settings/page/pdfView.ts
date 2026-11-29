import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { PDF_PLACEHOLDERS } from '../appearanceLogic';
import { uploadButton } from './assetsView';
import { Message } from './message';
import { type FileInfo, type Model } from './model';
import { saveBar } from './saveBarView';
import { codeBox, fileOf, glyph, HEADING, warnings } from './viewParts';
import { type H, type Translate } from './viewTypes';

/** The PDF header or footer: a small HTML editor, the placeholder chips and the logo upload. */
const chromeField = (h: H, model: Model, config: { file: 'pdf-header.html' | 'pdf-footer.html'; label: string; placeholder: string }, t: Translate): Html => {
  const headingId = `pdf-${config.file}-label`;

  return h.section([h.AriaLabelledBy(headingId)], [
    h.h2([h.Id(headingId), h.Class(`mb-1 ${HEADING}`)], [config.label]),
    model.appearance._tag === 'Ready' ? warnings(h, fileOf(model, config.file)) : null,
    h.div([h.Class('mt-2')], [codeBox(h, model, { file: config.file, language: 'html', label: config.label, lineNumbers: false, className: 'h-36', placeholder: config.placeholder })]),
    h.div([h.Role('group'), h.AriaLabel(t('spaceSettings.pdf.placeholders', { field: config.label })), h.Class('mt-2 flex flex-wrap items-center gap-1.5')], [
      h.span([h.Class('text-xs text-muted dark:text-muted')], [t('spaceSettings.pdf.insert')]),
      ...PDF_PLACEHOLDERS.map(text => h.button([h.Key(text), h.Type('button'), h.OnClick(Message.PressedInsert({ file: config.file, text })),
        h.Class('rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground hover:bg-surface-muted dark:bg-surface-muted dark:text-muted dark:hover:bg-surface-muted')], [text])),
      h.span([h.AriaHidden(true), h.Class('mx-1 h-4 w-px bg-surface-muted dark:bg-surface-muted')], []),
      uploadButton(h, model, config.file, t('spaceSettings.pdf.uploadLogo'), t),
    ]),
  ]);
};

const cssFile: FileInfo['file'] = 'export.css';

/** Tab 3: the PDF running header and footer, and the print stylesheet. */
export const pdfView = (h: H, model: Model, t: Translate): Html => h.div([], [
  h.p([h.Class('mb-4 text-xs text-muted dark:text-muted')], [t('spaceSettings.pdf.separateDocs')]),
  h.div([h.Class('space-y-6')], [
    chromeField(h, model, { file: 'pdf-header.html', label: t('spaceSettings.pdf.header'), placeholder: '<span>{{space}}</span><span>{{title}}</span>' }, t),
    chromeField(h, model, { file: 'pdf-footer.html', label: t('spaceSettings.pdf.footer'), placeholder: '<span>{{date}}</span><span>{{page}} / {{pages}}</span>' }, t),
    h.section([h.AriaLabelledBy('pdf-css-label')], [
      h.h2([h.Id('pdf-css-label'), h.Class(`mb-1 ${HEADING}`)], [t('spaceSettings.pdf.css')]),
      h.p([h.Class('mb-2 text-xs text-muted dark:text-muted')], [t('spaceSettings.pdf.cssHint')]),
      warnings(h, fileOf(model, cssFile)),
      h.div([h.Class('mt-2')], [codeBox(h, model, { file: cssFile, language: 'css', label: t('spaceSettings.pdf.css'), lineNumbers: true, className: 'h-64', placeholder: '' })]),
    ]),
  ]),
  saveBar(h, model, 'pdf', t, button(h, { isDisabled: model.saving === 'pdf' || model.home._tag === 'Loading', onClick: Message.PressedTestPdf() }, [glyph(h, 'fileDown', 'size-3.5'), ' ', t('spaceSettings.pdf.test')])),
]);
