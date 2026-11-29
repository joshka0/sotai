import { describe, expect, it } from 'vitest';
import { extractH1 } from './fixture.js';

describe('extractH1', () => {
  it('extracts a simple H1', () => {
    expect(extractH1('# Hello\n\nBody')).toBe('Hello');
  });

  it('returns null when there is no H1', () => {
    expect(extractH1('## Not an H1\n\nBody')).toBeNull();
  });

  it('strips ATX closing hashes', () => {
    expect(extractH1('# Hello #\n')).toBe('Hello');
  });

  it('ignores a "#" line inside a fenced code block', () => {
    const body = '```bash\n# not a heading\n```\n\n# Real Title\n';
    expect(extractH1(body)).toBe('Real Title');
  });

  it('picks the first H1 when there are several', () => {
    expect(extractH1('# First\n\n# Second\n')).toBe('First');
  });

  // The owner, 13.10.2026: the tree and tabs showed the syntax of a title.
  it('returns the title as plain text: markup resolved', () => {
    expect(extractH1('# ==Q4=={.green} **goals**\n')).toBe('Q4 goals');
    expect(extractH1('# :status[Ongoing]{color=green} Growth\n')).toBe('Ongoing Growth');
    expect(extractH1('# [Guide](https://example.com) to `npm`\n')).toBe('Guide to npm');
    expect(extractH1('# ++Under++ and ~~gone~~ and *it*\n')).toBe('Under and gone and it');
  });

  it('leaves an ordinary title exactly as typed', () => {
    for (const title of ['Hello World', 'Goals: Q4 2026', 'C++ and C++', '1. Intro', 'Q&A', 'List<T> guide', 'a == b']) {
      expect(extractH1(`# ${title}\n`)).toBe(title);
    }
  });
});
