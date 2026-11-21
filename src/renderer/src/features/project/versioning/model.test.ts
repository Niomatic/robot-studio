import { expect, it } from 'vitest';
import { patchLines } from './model';

it('colors patch headings separately from source lines that look like headings', () => {
  const patch = [
    'diff --git a/code/main.cpp b/code/main.cpp',
    'index 489ce0f..3e5126c 100644',
    '--- a/code/main.cpp',
    '+++ b/code/main.cpp',
    '@@ -1,2 +1,2 @@',
    '--- flags',
    '+++ flags',
    ' normal line',
  ].join('\n');
  expect(patchLines(patch).map(({ kind }) => kind)).toEqual(['meta', 'meta', 'meta', 'meta', 'hunk', 'deleted', 'added', 'context']);
});
