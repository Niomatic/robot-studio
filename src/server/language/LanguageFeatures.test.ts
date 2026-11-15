import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ProjectStore } from '../store';
import { applyRename } from './applyRename';
import { locateClangd } from './ClangdLocator';
import { LanguageService } from './LanguageService';
import type { CodeLocation, CodeSymbol } from './results';

const available = (await locateClangd()).available;
const header = 'struct Robot { int walkingSpeed; };\nint clampSpeed(int speed, int limit);\n';
const main = [
  '#include "robot.h"',
  'Robot robot;',
  'int clampSpeed(int speed, int limit) { return speed > limit ? limit : speed; }',
  'void setup() { robot.walkingSpeed = clampSpeed(3, 5); }',
  'void loop() {   robot.walkingSpeed++; }',
  '',
].join('\n');
let store: ProjectStore;
let language: LanguageService;
let partId: string;

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-language-features-'));
  store = new ProjectStore(dir);
  partId = String(store.dispatch({ type: 'part.add', moduleId: 'controller.arduino-nano' }, 'test').id);
  store.dispatch({ type: 'firmware.write', partId, path: 'main.ino', content: main }, 'test');
  store.dispatch({ type: 'firmware.write', partId, path: 'robot.h', content: header }, 'test');
  language = new LanguageService(store, dir);
});

afterAll(() => { language?.close(); store?.flush(); });

const ask = (kind: Parameters<LanguageService['query']>[0]['kind'], line = 1, column = 1, more: { endLine?: number; endColumn?: number; text?: string; path?: string } = {}) =>
  language.query({ partId, path: more.path ?? 'main.ino', kind, line, column, ...more });
const columnOf = (line: number, text: string, source = main) => source.split('\n')[line - 1].indexOf(text) + 1;

describe('the Code place on clangd', () => {
  it('refuses a range that leaves the file and a name that is not C++', async () => {
    await expect(ask('actions', 1, 1, { endLine: 99, endColumn: 1 })).rejects.toThrow('outside the source file');
    await expect(language.rename({ partId, path: 'main.ino', line: 2, column: 1, newName: '2fast' })).rejects.toThrow('not a valid C++ name');
  });

  it.skipIf(!available)('lists symbols, usages, highlights, hints and semantic tokens', async () => {
    const symbols = (await ask('symbols')).result as CodeSymbol[];
    expect(symbols.map((s) => s.name)).toEqual(expect.arrayContaining(['robot', 'clampSpeed', 'setup', 'loop']));
    expect(symbols.find((s) => s.name === 'setup')).toMatchObject({ line: 4, selectionLine: 4, selectionColumn: 6 });

    const usages = (await ask('references', 5, columnOf(5, 'walkingSpeed'))).result as CodeLocation[];
    expect(usages).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'robot.h', line: 1, column: columnOf(1, 'walkingSpeed', header) }),
      expect.objectContaining({ path: 'main.ino', line: 4 }),
      expect.objectContaining({ path: 'main.ino', line: 5, endColumn: columnOf(5, 'walkingSpeed') + 'walkingSpeed'.length }),
    ]));

    const highlights = (await ask('highlights', 2, columnOf(2, 'robot'))).result as { line: number }[];
    expect(highlights.map((h) => h.line).sort()).toEqual([2, 4, 5]);

    const hints = (await ask('inlayHints')).result as { line: number; label: string }[];
    expect(hints.filter((h) => h.line === 4).map((h) => h.label.trim())).toEqual(expect.arrayContaining(['speed:', 'limit:']));

    const tokens = (await ask('semanticTokens')).result as { legend: { tokenTypes: string[] }; data: number[] };
    expect(tokens.legend.tokenTypes).toContain('function');
    expect(tokens.data.length).toBeGreaterThan(0);
    expect(tokens.data.length % 5).toBe(0);

    const prepared = (await ask('prepareRename', 3, columnOf(3, 'clampSpeed') + 2)).result;
    expect(prepared).toMatchObject({ line: 3, column: columnOf(3, 'clampSpeed'), placeholder: 'clampSpeed' });
  }, 60_000);

  it.skipIf(!available)('formats a file without changing the project', async () => {
    const revision = store.rev;
    const formatted = (await ask('format')).result as { text: string; edits: unknown[] };
    expect(formatted.edits.length).toBeGreaterThan(0);
    expect(formatted.text).not.toContain('{   robot');
    expect(formatted.text).toContain('robot.walkingSpeed++;');
    expect(store.rev).toBe(revision);
  }, 60_000);

  it.skipIf(!available)('offers clangd\'s fix for a missing semicolon as an edit', async () => {
    const broken = main.replace('robot.walkingSpeed++;', 'robot.walkingSpeed++');
    let published = false;
    for (let i = 0; i < 40 && !published; i++) {
      published = !((await ask('diagnostics', 1, 1, { text: broken })).result as { pending: boolean }).pending;
      if (!published) await new Promise((resolve) => setTimeout(resolve, 150));
    }
    expect(published).toBe(true);
    const actions = (await ask('actions', 5, 1, { text: broken, endLine: 5, endColumn: broken.split('\n')[4].length + 1 })).result as { title: string; edits: { path: string; text: string }[] }[];
    expect(actions.some((a) => a.edits.some((e) => e.path === 'main.ino' && e.text === ';')), JSON.stringify(actions)).toBe(true);
  }, 60_000);

  it.skipIf(!available)('renames across files in one step that Undo takes back', async () => {
    const out = await applyRename(language, store, { partId, path: 'main.ino', line: 5, column: columnOf(5, 'walkingSpeed') + 1, newName: 'stride' }, 'test');
    expect(out).toEqual({ edits: 3, files: ['main.ino', 'robot.h'] });
    const text = (path: string) => store.project.firmware.find((f) => f.partId === partId && f.path === path)!.content;
    expect(text('robot.h')).toBe(header.replace('walkingSpeed', 'stride'));
    expect(text('main.ino')).toBe(main.replaceAll('walkingSpeed', 'stride'));
    store.undo('test');
    expect(text('robot.h')).toBe(header);
    expect(text('main.ino')).toBe(main);
  }, 60_000);
});
