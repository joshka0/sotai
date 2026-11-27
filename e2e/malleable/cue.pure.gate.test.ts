import { describe, expect, test } from 'vitest';
import { CHIP_ID, firstSentence, outlineCss } from '../../web/src/app/fk/agentSurface/cue.pure';

describe('malleable cue pure rules (JOS-39)', () => {
  test('P1 outlineCss includes both data-msg and data-msg-tag selectors for every listed mark', () => {
    const css = outlineCss({
      clicks: ['sidebar.RowToggled:{"id":"f1"}'],
      typing: ['header.IconToggled'],
    });

    expect(css).toContain(`#${CHIP_ID}:hover`);
    expect(css).toContain(`#${CHIP_ID}:focus-visible`);
    expect(css).toContain('[data-msg="sidebar.RowToggled:{\\"id\\":\\"f1\\"}"]');
    expect(css).toContain('[data-msg-tag="header.IconToggled"]');
  });

  test('P2 outlineCss does not match unlisted tools or prefix-overlapping tool names', () => {
    const rowOnly = outlineCss({ clicks: ['sidebar.Row'], typing: ['sidebar.Row'] });
    expect(rowOnly).toContain('[data-msg="sidebar.Row"]');
    expect(rowOnly).toContain('[data-msg-tag="sidebar.Row"]');
    expect(rowOnly).not.toContain('sidebar.RowToggled');
    expect(rowOnly).not.toContain('settings.EditedSite');

    const toggledOnly = outlineCss({
      clicks: ['sidebar.RowToggled:{"id":"f1"}'],
      typing: ['sidebar.RowToggled'],
    });
    expect(toggledOnly).toContain('[data-msg="sidebar.RowToggled:{\\"id\\":\\"f1\\"}"]');
    expect(toggledOnly).toContain('[data-msg-tag="sidebar.RowToggled"]');
    expect(toggledOnly).not.toContain('RowToggledX');
  });

  test('P3 outlineCss drops tool names outside ^[a-z]+\\.[A-Za-z]+$ to prevent CSS injection', () => {
    const malicious = [
      'sidebar.RowToggled] { } body { display: none',
      'sidebar.RowToggled:hover',
      'Sidebar.RowToggled',
      'sidebar.Row_Toggled',
      'sidebar.Row1',
      'sidebar',
      '.RowToggled',
      'sidebar.',
      'sidebar.RowToggled;color:red',
      '/*comment*/sidebar.RowToggled',
      '',
    ];

    expect(outlineCss({ clicks: malicious, typing: malicious })).toBe('');

    const mixed = outlineCss({
      clicks: [...malicious, 'sidebar.RowToggled:{"id":"f1"}'],
      typing: [...malicious, 'sidebar.RowToggled'],
    });
    expect(mixed).toContain('[data-msg="sidebar.RowToggled:{\\"id\\":\\"f1\\"}"]');
    expect(mixed).toContain('[data-msg-tag="sidebar.RowToggled"]');
    expect(mixed).not.toContain('display');
    expect(mixed).not.toContain('color:red');
    expect(mixed).not.toContain('/*');
    expect(mixed).not.toContain('Sidebar.RowToggled');
    expect(mixed).not.toContain('Row_Toggled');
    expect(mixed).not.toContain('Row1');
  });

  test('P4 outlineCss returns empty string for an empty mark set', () => {
    expect(outlineCss({ clicks: [], typing: [] })).toBe('');
  });

  test('P5 firstSentence returns non-empty first sentence and stops at first ". " or newline', () => {
    expect(firstSentence('Toggle a folder row')).toBe('Toggle a folder row');
    expect(firstSentence('Expand or collapse a folder. Only affects the sidebar.')).toBe('Expand or collapse a folder.');
    expect(firstSentence('First line\nSecond line')).toBe('First line');
    expect(firstSentence('Set v1.2 option. More details follow.')).toBe('Set v1.2 option.');
    expect(firstSentence('  Trimmed sentence. Second sentence.  ')).toBe('Trimmed sentence.');
    expect(firstSentence('')).toBe('');
    expect(firstSentence('   ')).toBe('');
  });
});
