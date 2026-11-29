import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { bracketMatching, HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Annotation, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, placeholder as placeholderExtension } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { Effect, Queue, Schema, Stream } from 'effect';
import { Command, Mount } from 'foldkit';
import { Message } from './message';
import { FileName } from './model';

/** A change that comes from the Model, not from the person typing: it must not echo back as an edit. */
const External = Annotation.define<boolean>();

const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.atom, t.tagName, t.controlKeyword], color: 'var(--cf-keyword)' },
  { tag: [t.string, t.special(t.string), t.attributeValue], color: 'var(--cf-string)' },
  { tag: [t.number, t.unit, t.color], color: 'var(--cf-number)' },
  { tag: [t.propertyName, t.attributeName, t.className], color: 'var(--cf-prop)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--cf-comment)', fontStyle: 'italic' },
  { tag: [t.punctuation, t.bracket, t.operator, t.angleBracket], color: 'var(--cf-muted)' },
  { tag: t.invalid, color: 'var(--cf-danger)' },
]);

/** Colors come from custom properties on the wrapper, so light and dark follow the app's theme tokens. */
const theme = EditorView.theme({
  '&': { height: '100%', color: 'var(--cf-fg)', backgroundColor: 'var(--cf-bg)', fontSize: '12.5px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: '1.55', overflow: 'auto' },
  '.cm-content': { caretColor: 'var(--cf-fg)', padding: '6px 0' },
  '.cm-line': { padding: '0 8px' },
  '.cm-gutters': { backgroundColor: 'var(--cf-bg)', color: 'var(--cf-muted)', border: 'none' },
  '.cm-cursor': { borderLeftColor: 'var(--cf-fg)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--cf-selection)' },
  '.cm-placeholder': { color: 'var(--cf-muted)' },
  '.cm-matchingBracket': { backgroundColor: 'var(--cf-selection)', outline: 'none' },
});

/** The wrapper's classes set the editor's colors from the theme tokens. */
export const EDITOR_COLORS = '[--cf-fg:var(--theme-foreground)] [--cf-bg:var(--theme-surface)] [--cf-muted:var(--theme-muted)] [--cf-selection:var(--theme-selection)] [--cf-keyword:var(--theme-accent)] [--cf-string:var(--theme-success)] [--cf-number:var(--theme-warning)] [--cf-prop:var(--theme-accent)] [--cf-comment:var(--theme-muted)] [--cf-danger:var(--theme-danger)]';

/**
 * The editors that are on screen, by the file they edit. The Model holds the text; an editor is a DOM object, so it lives
 * here, and the Commands below reach it by file. At most one editor per file is mounted.
 */
const editors = new Map<string, EditorView>();

/** Builds a CodeMirror editor for one text file under the stable rules of the React field: syntax colors, history, no Tab trap. */
const create = (host: Element, options: { language: 'css' | 'html'; ariaLabel: string; placeholder: string; lineNumbers: boolean; text: string }, onChange: (text: string) => void): EditorView => {
  const extensions: Extension[] = [
    history(), keymap.of([...defaultKeymap, ...historyKeymap]), options.language === 'css' ? css() : html(), syntaxHighlighting(highlight), theme,
    bracketMatching(), EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': options.ariaLabel, spellcheck: 'false', autocapitalize: 'none', autocorrect: 'off' }),
    EditorView.updateListener.of(update => {
      if (update.docChanged && !update.transactions.some(transaction => transaction.annotation(External))) onChange(update.state.doc.toString());
    }),
  ];

  if (options.lineNumbers) extensions.push(lineNumbers());

  if (options.placeholder !== '') extensions.push(placeholderExtension(options.placeholder));

  return new EditorView({ state: EditorState.create({ doc: options.text, extensions }), parent: host });
};

/** The editor of a file, started with the text the Model holds. Typing sends `EditedFile`; the editor is not rebuilt by a redraw. */
export const CodeEditor = Mount.defineStream('SettingsCodeEditor', {
  args: { file: FileName, language: Schema.Literals(['css', 'html']), ariaLabel: Schema.String, placeholder: Schema.String, lineNumbers: Schema.Boolean, text: Schema.String },
  messages: [Message.EditedFile],
  execute: ({ element, file, language, ariaLabel, placeholder, lineNumbers: withNumbers, text }) => Stream.callback<typeof Message.EditedFile.Type>(queue => Effect.acquireRelease(
    Effect.sync(() => {
      const editor = create(element, { language, ariaLabel, placeholder, lineNumbers: withNumbers, text }, content => Queue.offerUnsafe(queue, Message.EditedFile({ file, content })));
      editors.set(file, editor);

      return editor;
    }),
    editor => Effect.sync(() => { if (editors.get(file) === editor) editors.delete(file); editor.destroy(); }),
  ).pipe(Effect.flatMap(() => Effect.never))),
});

/** The Model's text changed from outside (a reload, Discard, Keep mine): the editor shows it without sending it back. */
export const SyncEditor = Command.define('SettingsSyncEditor', {
  args: { file: FileName, text: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ file, text }) => Effect.sync(() => {
    const editor = editors.get(file);
    const current = editor?.state.doc.toString();

    if (editor && current !== undefined && current !== text) editor.dispatch({ changes: { from: 0, to: current.length, insert: text }, annotations: External.of(true) });

    return Message.EffectFinished();
  }),
});

/** Replaces the selection (or inserts at the caret) and puts the caret after the text. The change reaches the Model as a typed one. */
export const InsertAtCursor = Command.define('SettingsInsertAtCursor', {
  args: { file: FileName, text: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ file, text }) => Effect.sync(() => {
    const editor = editors.get(file);

    if (editor) {
      const { from, to } = editor.state.selection.main;
      editor.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input.type' });
      editor.focus();
    }

    return Message.EffectFinished();
  }),
});
