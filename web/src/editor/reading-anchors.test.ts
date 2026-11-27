/**
 * Items 1-12 of marks-failure-list.md: where a comment thread's source range is in Reading mode's rendered text.
 *
 * Every case builds a Markdown source and the text Reading mode shows for it, picks a range in the source the way
 * a thread stores it, and checks what `locateInRendered` returns: the slice of `rendered` it names is the visible
 * text of the range, or the answer is null. A wrong occurrence is the bug that matters most: a mark on the wrong
 * word is worse than no mark.
 */
import { describe, expect, it } from 'vitest';
import { locateInRendered } from './reading-anchors';

/** The range of the `nth` (0-based) occurrence of `text` in `source`. */
function at(source: string, text: string, nth = 0): { from: number; to: number } {
  let from = -1;

  for (let i = 0; i <= nth; i++) {
    from = source.indexOf(text, from + 1);

    if (from < 0) throw new Error(`fixture: no occurrence ${nth} of ${JSON.stringify(text)}`);
  }

  return { from, to: from + text.length };
}

/** What the answer shows: the text of `rendered` it covers, or null. */
function shown(source: string, range: { from: number; to: number }, rendered: string): string | null {
  const found = locateInRendered(source, range, rendered);

  return found && rendered.slice(found.from, found.to);
}

describe('locateInRendered', () => {
  it('1 plain text that occurs once: the offsets cover exactly that text', () => {
    const source = 'The hiring plan keeps two engineering roles open.';
    const range = at(source, 'two engineering roles');
    expect(locateInRendered(source, range, source)).toEqual({ from: 22, to: 43 });
    expect(shown(source, range, source)).toBe('two engineering roles');
  });

  it('1 plain text after other text: the offsets are those of the rendered string, not the source', () => {
    const source = '## Plan\n\nFinance needs the revised travel numbers.';
    const rendered = 'PlanFinance needs the revised travel numbers.';
    const found = locateInRendered(source, at(source, 'revised travel'), rendered);
    expect(found).toEqual({ from: rendered.indexOf('revised travel'), to: rendered.indexOf('revised travel') + 'revised travel'.length });
  });

  describe('2 markup inside the range: only the visible text is covered', () => {
    const cases: Array<[string, string, string, string, string]> = [
      ['bold', 'Sign off the **budget review** today.', 'Sign off the budget review today.', '**budget review**', 'budget review'],
      ['emphasis', 'Sign off the _budget review_ today.', 'Sign off the budget review today.', '_budget review_', 'budget review'],
      ['code', 'Run `npm test` before merging.', 'Run npm test before merging.', '`npm test`', 'npm test'],
      ['link', 'Read [the travel policy](https://intranet.example.com/hr/travel) first.', 'Read the travel policy first.', '[the travel policy](https://intranet.example.com/hr/travel)', 'the travel policy'],
      ['wiki link', 'Ask [[Finance Team]] about it.', 'Ask Finance Team about it.', '[[Finance Team]]', 'Finance Team'],
      ['wiki link with label', 'Ask [[Finance Team|the finance desk]] about it.', 'Ask the finance desk about it.', '[[Finance Team|the finance desk]]', 'the finance desk'],
      ['html span', 'Ask <span class="note">the finance desk</span> about it.', 'Ask the finance desk about it.', '<span class="note">the finance desk</span>', 'the finance desk'],
    ];

    it.each(cases)('%s', (_name, source, rendered, marked, visible) => {
      expect(shown(source, at(source, marked), rendered)).toBe(visible);
    });

    it('a range that covers markup and the words around it covers the words, with no markup character', () => {
      const source = 'Please sign off the **budget review** today.';
      const rendered = 'Please sign off the budget review today.';
      expect(shown(source, at(source, 'sign off the **budget review** today'), rendered)).toBe('sign off the budget review today');
    });
  });

  describe('3 a range that starts or ends inside markup never includes hidden characters', () => {
    const source = 'Sign off the **bold budget** review today.';
    const rendered = 'Sign off the bold budget review today.';

    it('starts inside the opening mark', () => {
      const covered = shown(source, at(source, '*bold budget'), rendered);
      expect(covered === null || covered === 'bold budget').toBe(true);
    });

    it('ends inside the closing mark', () => {
      const covered = shown(source, at(source, 'bold budget*'), rendered);
      expect(covered === null || covered === 'bold budget').toBe(true);
    });

    it('cuts a word in half between the marks', () => {
      const covered = shown('The **bold** move.', at('The **bold** move.', '**bo'), 'The bold move.');
      expect(covered === null || covered === 'bo').toBe(true);
      const tail = shown('The **bold** move.', at('The **bold** move.', 'ld**'), 'The bold move.');
      expect(tail === null || tail === 'ld').toBe(true);
    });

    it('starts inside a link target', () => {
      const linked = 'Read [the policy](https://intranet.example.com/policy) first.';
      const covered = shown(linked, at(linked, '](https://intranet.example.com/policy) first'), 'Read the policy first.');
      expect(covered === null || covered === 'first').toBe(true);
    });
  });

  describe('4 a repeated phrase: the n-th source occurrence maps to the n-th rendered occurrence', () => {
    const source = 'Review the budget now.\n\nLater, the budget slips.\n\nFinally the budget closes.';
    const rendered = 'Review the budget now.\n\nLater, the budget slips.\n\nFinally the budget closes.';
    const starts = [rendered.indexOf('budget'), rendered.indexOf('budget', 20), rendered.lastIndexOf('budget')];

    it.each([0, 1, 2])('occurrence %i', (nth) => {
      expect(locateInRendered(source, at(source, 'budget', nth), rendered)).toEqual({ from: starts[nth], to: starts[nth] + 'budget'.length });
    });

    it('with markup around an earlier copy, the later copy is still the later one', () => {
      const marked = 'The **budget** is open.\n\nThe budget is closed.';
      const shownText = 'The budget is open.\n\nThe budget is closed.';
      expect(locateInRendered(marked, at(marked, 'budget', 1), shownText)).toEqual({ from: shownText.lastIndexOf('budget'), to: shownText.lastIndexOf('budget') + 6 });
    });

    it('a longer phrase that repeats is counted as a phrase, not as its first word', () => {
      const phrase = 'Budget sign-off is due on Friday. Budget sign-off is due on Monday.';
      expect(locateInRendered(phrase, at(phrase, 'Budget sign-off is due on Monday'), phrase)).toEqual({ from: 34, to: 66 });
    });
  });

  describe('5 a copy of the phrase that the source hides', () => {
    it('in a link target (budget-plan in the URL): it does not shift the count', () => {
      const source = 'Read [the notes](https://example.com/budget-plan) and the budget plan.';
      const rendered = 'Read the notes and the budget plan.';
      expect(shown(source, at(source, 'budget plan'), rendered)).toBe('budget plan');
      expect(locateInRendered(source, at(source, 'budget plan'), rendered)?.from).toBe(rendered.indexOf('budget plan'));
    });

    it('in a link title: it does not shift the count', () => {
      const source = 'Read [the notes](https://example.com "budget plan") and the budget plan.';
      const rendered = 'Read the notes and the budget plan.';
      expect(locateInRendered(source, at(source, 'budget plan', 1), rendered)?.from).toBe(rendered.indexOf('budget plan'));
    });

    it('in an html attribute: it does not shift the count', () => {
      const source = 'Open <a title="budget plan" href="/p/1">the file</a>, then the budget plan.';
      const rendered = 'Open the file, then the budget plan.';
      expect(locateInRendered(source, at(source, 'budget plan', 1), rendered)?.from).toBe(rendered.indexOf('budget plan'));
    });

    it('in an html comment: it does not shift the count', () => {
      const source = '<!-- check the budget plan -->\nThe budget plan is final.';
      const rendered = 'The budget plan is final.';
      expect(locateInRendered(source, at(source, 'budget plan', 1), rendered)?.from).toBe(rendered.indexOf('budget plan'));
    });

    it('rendered text with an extra copy: null, never the wrong occurrence', () => {
      const source = 'The budget plan is final.\n\nThe budget plan is public.';
      const rendered = 'The budget plan is final.\n\nA footer repeats budget plan here.\n\nThe budget plan is public.';
      expect(locateInRendered(source, at(source, 'budget plan', 1), rendered)).toBeNull();
    });

    it('a hidden comment copy that the source counts but rendered does not: the counts differ, so null or the right one', () => {
      const source = 'The budget plan is final.\n\n%%budget plan draft%%\n\nThe budget plan is public.';
      const rendered = 'The budget plan is final.\n\nThe budget plan is public.';
      const found = locateInRendered(source, at(source, 'budget plan', 2), rendered);
      expect(found === null || found.from === rendered.lastIndexOf('budget plan')).toBe(true);
    });
  });

  describe('6 a range across two blocks tolerates whitespace differences', () => {
    // The rendered text comes from reading-text.ts, which puts whitespace between blocks (see D6 in reading-text.dom.test.ts),
    // so blocks never touch with no character between them.
    const separators = ['\n\n', '\n', ' '];
    it.each(separators.map((s) => [JSON.stringify(s), s]))('two paragraphs, rendered with %s between them', (_label, separator) => {
      const source = 'Finance signs off on Friday.\n\nLegal reviews on Tuesday.';
      const rendered = `Finance signs off on Friday.${separator}Legal reviews on Tuesday.`;
      const covered = shown(source, at(source, 'on Friday.\n\nLegal reviews'), rendered);
      expect(covered).toBe(`on Friday.${separator}Legal reviews`);
    });

    it.each(separators.map((s) => [JSON.stringify(s), s]))('a list item to the next item, rendered with %s between items: the list marks are not covered', (_label, separator) => {
      const source = '- Book the room\n- Send the agenda\n- Collect the notes';
      const rendered = ['Book the room', 'Send the agenda', 'Collect the notes'].join(separator);
      expect(shown(source, at(source, 'the room\n- Send the'), rendered)).toBe(`the room${separator}Send the`);
    });

    it.each(separators.map((s) => [JSON.stringify(s), s]))('an ordered list item to the next item, rendered with %s between items', (_label, separator) => {
      const source = '1. Book the room\n2. Send the agenda';
      const rendered = `Book the room${separator}Send the agenda`;
      expect(shown(source, at(source, 'room\n2. Send'), rendered)).toBe(`room${separator}Send`);
    });

    it.each(separators.map((s) => [JSON.stringify(s), s]))('a heading to the paragraph below it, rendered with %s between them: the # is not covered', (_label, separator) => {
      const source = '## Quarterly plan\n\nFinance needs the numbers.';
      const rendered = `Quarterly plan${separator}Finance needs the numbers.`;
      expect(shown(source, at(source, 'plan\n\nFinance'), rendered)).toBe(`plan${separator}Finance`);
    });
  });

  describe('7 a range that is only markup or whitespace is null', () => {
    const source = 'Sign off the **budget** review.\n\n---\n\nThen ship.';
    const rendered = 'Sign off the budget review.Then ship.';
    it.each([
      ['an opening bold mark', '**', 0],
      ['spaces', ' ', 1],
      ['a blank line', '\n\n', 0],
      ['a thematic break', '---', 0],
    ])('%s', (_name, text, nth) => {
      expect(locateInRendered(source, at(source, text, nth), rendered)).toBeNull();
    });
  });

  describe('8 text that rendered does not contain is null', () => {
    it('front matter', () => {
      const source = '---\ntitle: Quarterly roadmap\nowner: Finance\n---\n\nThe plan is open.';
      expect(locateInRendered(source, at(source, 'title: Quarterly roadmap'), 'The plan is open.')).toBeNull();
    });

    it('a fenced block that renders as something else', () => {
      const source = 'Diagram:\n\n```mermaid\ngraph TD; Intake-->Review\n```\n\nDone.';
      const rendered = 'Diagram:Intake Review Done.';
      expect(locateInRendered(source, at(source, 'graph TD; Intake-->Review'), rendered)).toBeNull();
    });

    it('a deleted block', () => {
      const source = 'Keep this line.\n\nThe vendor contract expires in May.\n\nKeep this one too.';
      const rendered = 'Keep this line.\n\nKeep this one too.';
      expect(locateInRendered(source, at(source, 'The vendor contract expires in May.'), rendered)).toBeNull();
    });
  });

  describe('9 an empty, reversed or outside range is null and never throws', () => {
    const source = 'Finance needs the revised travel numbers.';
    it.each([
      ['empty', { from: 8, to: 8 }],
      ['reversed', { from: 20, to: 8 }],
      ['negative start', { from: -5, to: 7 }],
      ['past the end', { from: 30, to: 500 }],
      ['wholly outside', { from: 500, to: 520 }],
      ['not a number', { from: Number.NaN, to: 7 }],
    ])('%s', (_name, range) => {
      expect(() => locateInRendered(source, range, source)).not.toThrow();
      expect(locateInRendered(source, range, source)).toBeNull();
    });

    it('an empty source and an empty rendered text', () => {
      expect(locateInRendered('', { from: 0, to: 0 }, '')).toBeNull();
      expect(locateInRendered(source, { from: 0, to: 7 }, '')).toBeNull();
    });
  });

  describe('10 non-ASCII text: offsets are UTF-16 code units that slice rendered to the visible text', () => {
    const cases: Array<[string, string, string, string]> = [
      ['Cyrillic', 'Утвердите **бюджет проекта** сегодня.', 'Утвердите бюджет проекта сегодня.', 'бюджет проекта'],
      ['CJK', '来週までに**予算の承認**をお願いします。', '来週までに予算の承認をお願いします。', '予算の承認'],
      ['emoji with surrogate pairs', 'Ship the **🚀 launch 🎉** on Friday.', 'Ship the 🚀 launch 🎉 on Friday.', '🚀 launch 🎉'],
      ['combining marks', 'Meet at the **café on Rue Cler** today.', 'Meet at the café on Rue Cler today.', 'café on Rue Cler'],
    ];

    it.each(cases)('%s', (_name, source, rendered, visible) => {
      const marked = source.slice(source.indexOf('**') + 2, source.lastIndexOf('**'));
      expect(marked).toBe(visible);
      expect(shown(source, at(source, marked), rendered)).toBe(visible);
      expect(locateInRendered(source, at(source, marked), rendered)?.from).toBe(rendered.indexOf(visible));
    });

    it('a phrase after an emoji is placed after the two code units of each emoji', () => {
      const source = '🚀🚀 Budget is due. Budget is closed.';
      const rendered = '🚀🚀 Budget is due. Budget is closed.';
      expect(locateInRendered(source, at(source, 'Budget', 1), rendered)).toEqual({ from: rendered.lastIndexOf('Budget'), to: rendered.lastIndexOf('Budget') + 6 });
    });
  });

  describe('11 case and punctuation', () => {
    it('a match is exact: the range does not match another case', () => {
      expect(locateInRendered('The Budget is due.', at('The Budget is due.', 'Budget'), 'The budget is due.')).toBeNull();
    });

    it('a repeated phrase in two cases is not confused', () => {
      const source = 'Budget first. budget second.';
      expect(shown(source, at(source, 'budget'), source)).toBe('budget');
      expect(locateInRendered(source, at(source, 'budget'), source)?.from).toBe(source.indexOf('budget'));
      expect(locateInRendered(source, at(source, 'Budget'), source)?.from).toBe(0);
    });

    it.each([
      ['trailing comma', 'The budget, then the plan.', 'budget'],
      ['in parentheses', 'The plan (budget) is open.', 'budget'],
      ['quoted', 'He said "budget" twice.', 'budget'],
    ])('a phrase next to punctuation: %s', (_name, source, phrase) => {
      expect(shown(source, at(source, phrase), source)).toBe(phrase);
    });
  });

  describe('12 a phrase that is also a substring of a longer word', () => {
    const source = 'The cat sat. We concatenate strings. Another cat left.';
    it('the first standalone copy', () => {
      expect(locateInRendered(source, at(source, 'cat'), source)).toEqual({ from: 4, to: 7 });
    });

    it('the last standalone copy is the last one in rendered', () => {
      expect(locateInRendered(source, at(source, 'cat', 2), source)).toEqual({ from: source.lastIndexOf('cat'), to: source.lastIndexOf('cat') + 3 });
    });

    it('the copy inside the longer word: the right place, or null', () => {
      const found = locateInRendered(source, at(source, 'cat', 1), source);
      expect(found === null || found.from === source.indexOf('concatenate') + 3).toBe(true);
    });

    it('with markup around the copies, the count stays consistent between source and rendered', () => {
      const marked = 'The **cat** sat. We concatenate strings. Another **cat** left.';
      const rendered = 'The cat sat. We concatenate strings. Another cat left.';
      const found = locateInRendered(marked, at(marked, 'cat', 2), rendered);
      expect(found).toEqual({ from: rendered.lastIndexOf('cat'), to: rendered.lastIndexOf('cat') + 3 });
    });
  });
});
