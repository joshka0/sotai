import { describe, expect, it } from 'vitest';
import { pickAnchor } from './viewportAnchor.pure';

const lines = (...texts: string[]) => texts.map(text => ({ text }));

describe('pickAnchor', () => {
  it('does not take a shorter heading whose text is a prefix of the anchor', () => {
    expect(pickAnchor(lines('Section 3', 'Section 4', 'Section 5'), 'Section 40')).toBeUndefined();
  });

  it('takes the heading itself once it is drawn', () => {
    expect(pickAnchor(lines('Section 4', 'Section 40', 'Section 41'), 'Section 40')?.text).toBe('Section 40');
  });

  it('finds a Reading heading in a Live line that keeps its marker', () => {
    expect(pickAnchor(lines('## Section 4', '## Section 40'), 'Section 40')?.text).toBe('## Section 40');
  });

  it('finds one Live line inside a longer Reading paragraph', () => {
    expect(pickAnchor(lines('another line', 'first part of it'), 'first part of it, then more')?.text).toBe('first part of it');
  });

  it('matches Cyrillic text on word edges too', () => {
    expect(pickAnchor(lines('Розділ номер 4'), 'Розділ номер 40')).toBeUndefined();
  });

  it('ignores a short block that would match almost anywhere', () => {
    expect(pickAnchor(lines('Section'), 'Section 40')).toBeUndefined();
  });
});
