import { expect, it } from 'vitest';
import { rewriteLegacyMarkers, rewriteLegacyCss } from './legacyMarkers.pure.js';

it('D15: rewrites HTML classes and attribute names without rewriting attribute values or text', () => {
  const before = '<section class="folio-task folio-comment-anchor folio-bg-red portfolio" title="folio-bg-red" data-folio-report="folio-task" data-folio-clip="yes"><span>folio-task</span></section>';
  const after = '<section class="sotai-task sotai-comment-anchor sotai-bg-red portfolio" title="folio-bg-red" data-sotai-report="folio-task" data-sotai-clip="yes"><span>folio-task</span></section>';
  expect(rewriteLegacyMarkers(before)).toBe(after);
  expect(rewriteLegacyMarkers(after)).toBe(after);
});

it('D15: Markdown prose and fenced or inline HTML examples remain data', () => {
  const data = 'A Folio page uses folio-task and data-folio-report.\n\n`<div class="folio-task" data-folio-report>`\n\n~~~html\n<div class="folio-task" data-folio-report>\n~~~\n';
  expect(rewriteLegacyMarkers(data)).toBe(data);
});

it('D15: CSS selectors migrate while comments, strings and attribute values remain data', () => {
  const before = '/* .folio-task [data-folio-report] */\r\n@media print { .folio-task:hover, :is(.folio-comment-anchor), [data-folio-report="folio-task"] { content: ".folio-task"; --example: \'data-folio-report\'; background: url("folio-task.png"); } }\r\n.portfolio, .my-folio-task { color: red; }';
  const after = '/* .folio-task [data-folio-report] */\r\n@media print { .sotai-task:hover, :is(.sotai-comment-anchor), [data-sotai-report="folio-task"] { content: ".folio-task"; --example: \'data-folio-report\'; background: url("folio-task.png"); } }\r\n.portfolio, .my-folio-task { color: red; }';
  expect(rewriteLegacyCss(before)).toBe(after);
  expect(rewriteLegacyCss(after)).toBe(after);
  expect(rewriteLegacyCss('')).toBe('');
});
