import { describe, expect, it } from 'vitest';
import { searchCode, type SourceFile } from './codeSearch';

const files: SourceFile[] = [
  { partId: 'U1', path: 'gait.h', content: 'float stride = 0;\nif (stride > MAX_STRIDE_MM) stride = MAX_STRIDE_MM;\r\n// Stride ends here' },
  { partId: 'U2', path: 'main.py', content: 'STRIDE = 3\nprint(STRIDE)\n' },
];

describe('code search', () => {
  it('finds text in every file, one-based, ignoring case unless asked', () => {
    const { hits, truncated } = searchCode(files, { query: 'stride' });
    expect(truncated).toBe(false);
    expect(hits.filter((h) => h.path === 'gait.h').map((h) => [h.line, h.column])).toEqual([[1, 7], [2, 5], [2, 18], [2, 29], [2, 42], [3, 4]]);
    expect(hits.filter((h) => h.partId === 'U2')).toHaveLength(2);
    expect(searchCode(files, { query: 'stride', matchCase: true }).hits.map((h) => [h.line, h.column])).toEqual([[1, 7], [2, 5], [2, 29]]);
  });

  it('matches whole words and regular expressions, and refuses one that does not parse', () => {
    expect(searchCode(files, { query: 'stride', wholeWord: true, matchCase: true }).hits).toHaveLength(3);
    const regex = searchCode(files, { query: 'MAX_\\w+', regex: true, matchCase: true }).hits;
    expect(regex.map((h) => [h.column, h.length])).toEqual([[14, 13], [38, 13]]);
    expect(() => searchCode(files, { query: '(', regex: true })).toThrow(/not a valid regular expression/);
    expect(() => searchCode(files, { query: '' })).toThrow(/Give the text/);
    // A pattern that can match nothing reports nothing and ends.
    expect(searchCode(files, { query: 'q*', regex: true, matchCase: true }).hits).toEqual([]);
    // Text that would be an expression is searched as written.
    expect(searchCode([{ partId: 'U1', path: 'a.h', content: 'a.b(c)' }], { query: 'b(c)' }).hits).toHaveLength(1);
  });

  it('stops at its limit and says so; long lines are shown around the match', () => {
    const many = [{ partId: 'U1', path: 'x.h', content: 'a'.repeat(30) }];
    expect(searchCode(many, { query: 'a', limit: 10 })).toMatchObject({ truncated: true });
    expect(searchCode(many, { query: 'a', limit: 10 }).hits).toHaveLength(10);
    const long = searchCode([{ partId: 'U1', path: 'x.h', content: `${'.'.repeat(400)}needle${'.'.repeat(400)}` }], { query: 'needle' }).hits[0];
    expect(long.column).toBe(401);
    expect(long.text).toContain('needle');
    expect(long.text.length).toBeLessThanOrEqual(242);
  });
});
