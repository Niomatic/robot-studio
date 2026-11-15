import { describe, expect, it } from 'vitest';
import { carryAuthors, clearAuthor, matchLines, runsOf } from './lineAuthors';

const lines = (text: string) => text.split('\n');

describe('who changed which line', () => {
  it('matches unchanged lines across an insertion and a rewrite', () => {
    expect(matchLines(lines('a\nb\nc\nd'), lines('a\nx\nb\nc\nD'))).toEqual([0, -1, 1, 2, -1]);
  });

  it('keeps marks on lines that stay and gives new lines to whoever wrote them', () => {
    const v1 = lines('void loop() {\n  step();\n}');
    const v2 = lines('void loop() {\n  read();\n  step();\n}');
    const agent = carryAuthors(v1, [null, null, null], v2, 'agent');
    expect(agent).toEqual([null, 'agent', null, null]);
    const v3 = lines('void loop() {\n  read();\n  step(); // walk\n}');
    expect(carryAuthors(v2, agent, v3, 'me')).toEqual([null, 'agent', 'me', null]);
  });

  it('forgets the agent marks once seen, and draws runs one-based', () => {
    const marks = ['agent', 'agent', null, 'me'] as const;
    expect(runsOf([...marks])).toEqual([{ from: 1, to: 2, who: 'agent' }, { from: 4, to: 4, who: 'me' }]);
    expect(clearAuthor([...marks], 'agent')).toEqual([null, null, null, 'me']);
  });

  it('marks only the middle of a very large rewrite instead of comparing it line by line', () => {
    const before = Array.from({ length: 3000 }, (_, i) => `a${i}`);
    const after = ['head', ...before.slice(1, 2999).map((l) => `${l}!`), 'a2999'];
    const marks = carryAuthors(before, before.map(() => null), after, 'agent');
    expect(marks[0]).toBe('agent');
    expect(marks[2999]).toBeNull();
  });
});
