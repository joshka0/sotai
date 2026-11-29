import { describe, expect, it } from 'vitest';
import { splitAnswer } from './assistantAnswerSegments';

describe('splitAnswer (ADR 0048)', () => {
  it('splits Markdown around a closed openui fence and keeps other fences in Markdown', () => {
    const text = ['Intro', '```ts', 'const a = 1;', '```', '```openui', 'root = Answer([])', '```', 'Outro'].join('\n');
    expect(splitAnswer(text)).toEqual([
      { kind: 'markdown', text: 'Intro\n```ts\nconst a = 1;\n```' },
      { kind: 'openui', program: 'root = Answer([])', complete: true },
      { kind: 'markdown', text: 'Outro' },
    ]);
  });

  it('marks an unclosed fence incomplete, and ignores an openui fence nested in another fence', () => {
    expect(splitAnswer('Text\n````openui-lang\nroot = Answer([h])\n```')).toEqual([
      { kind: 'markdown', text: 'Text' },
      { kind: 'openui', program: 'root = Answer([h])\n```', complete: false },
    ]);
    expect(splitAnswer('~~~md\n```openui\nx\n```\n~~~')).toEqual([{ kind: 'markdown', text: '~~~md\n```openui\nx\n```\n~~~' }]);
  });
});
