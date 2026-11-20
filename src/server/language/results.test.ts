import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { applyEdits, renameFiles, toActions, toInlayHints, toLocations, toPrepareRename, toSymbols, workspaceEdits } from './results';

const at = (line: number, character: number) => ({ line, character });
const span = (l1: number, c1: number, l2: number, c2: number) => ({ start: at(l1, c1), end: at(l2, c2) });
const root = join(tmpdir(), 'robot-results');
const fileAt = (path: string, text = '') => ({ path, uri: pathToFileURL(join(root, path)).href, text });
const main = fileAt('main.ino', 'int speed = 1;\nvoid loop() { speed++; }\n');
const header = fileAt('robot.h', 'extern int speed;\n');
const pins = fileAt('pins.h', '#define PIN_LED 13\n');
const files = [main, header, pins];

describe('clangd answers in the Code place\'s shape', () => {
  it('applies edits from the end, keeping the order of edits at one place, across \\r\\n lines', () => {
    expect(applyEdits('ab\r\ncd', [{ range: span(1, 0, 1, 1), newText: 'X' }, { range: span(0, 2, 0, 2), newText: '1' }, { range: span(0, 2, 0, 2), newText: '2' }])).toBe('ab12\r\nXd');
    // A character past the end of a line stops at the line's end, not in the next line.
    expect(applyEdits('ab\ncd', [{ range: span(0, 9, 0, 9), newText: '!' }])).toBe('ab!\ncd');
    expect(() => applyEdits('x', [{ newText: 'y' } as never])).toThrow(/without a range/);
  });

  it('maps locations to project paths, one-based with their ends, and the rest as external', () => {
    const external = pathToFileURL(join(root, 'toolchain', 'Arduino.h')).href;
    expect(toLocations([{ uri: header.uri, range: span(0, 11, 0, 16) }, { targetUri: external, targetRange: span(3, 0, 9, 1), targetSelectionRange: span(4, 2, 4, 7) }], files))
      .toEqual([{ path: 'robot.h', line: 1, column: 12, endLine: 1, endColumn: 17 }, { external: true, uri: external, line: 5, column: 3 }]);
    expect(toLocations(null, files)).toEqual([]);
  });

  it('keeps the symbol tree and joins the parts of a hint', () => {
    const symbols = toSymbols([{ name: 'gait', kind: 3, range: span(0, 0, 9, 1), selectionRange: span(0, 10, 0, 14), children: [{ name: 'update', detail: 'bool (float)', kind: 12, range: span(2, 2, 8, 3), selectionRange: span(2, 14, 2, 20) }] }]);
    expect(symbols[0]).toMatchObject({ name: 'gait', line: 1, selectionColumn: 11, children: [{ name: 'update', detail: 'bool (float)', line: 3, endLine: 9, selectionLine: 3, selectionColumn: 15, children: [] }] });
    expect(toInlayHints([{ position: at(4, 20), label: [{ value: 'joint' }, { value: ':' }], kind: 2, paddingRight: true }, { position: at(0, 0), label: '' }]))
      .toEqual([{ line: 5, column: 21, label: 'joint:', kind: 2, paddingRight: true }]);
  });

  it('keeps only code actions that edit project files', () => {
    const fix = { title: "insert ';'", kind: 'quickfix', isPreferred: true, edit: { changes: { [main.uri]: [{ range: span(1, 20, 1, 20), newText: ';' }] } } };
    const elsewhere = { title: 'edit a header of the toolchain', edit: { changes: { 'file:///toolchain/Arduino.h': [{ range: span(0, 0, 0, 0), newText: 'x' }] } } };
    const command = { title: 'tweak', command: { command: 'clangd.applyTweak' } };
    expect(toActions([fix, elsewhere, command], files)).toEqual([{ title: "insert ';'", kind: 'quickfix', isPreferred: true, edits: [{ path: 'main.ino', line: 2, column: 21, endLine: 2, endColumn: 21, text: ';' }] }]);
    expect(workspaceEdits({ documentChanges: [{ kind: 'create', uri: 'file:///new.h' }] }, files).outside).toEqual(['create file:///new.h']);
  });

  it('turns a rename into whole files, and refuses one into the pin map or the toolchain', () => {
    const edit = { changes: { [main.uri]: [{ range: span(0, 4, 0, 9), newText: 'pace' }, { range: span(1, 14, 1, 19), newText: 'pace' }], [header.uri]: [{ range: span(0, 11, 0, 16), newText: 'pace' }] } };
    expect(renameFiles(edit, files, [{ path: 'pins.h', follows: 'the schematic' }])).toEqual({ edits: 3, files: [{ path: 'main.ino', content: 'int pace = 1;\nvoid loop() { pace++; }\n' }, { path: 'robot.h', content: 'extern int pace;\n' }] });
    expect(() => renameFiles({ changes: { [pins.uri]: [{ range: span(0, 8, 0, 15), newText: 'PIN_LAMP' }] } }, files, [{ path: 'pins.h', follows: 'the schematic' }])).toThrow(/generated from the schematic/);
    expect(() => renameFiles({ changes: { 'file:///toolchain/Arduino.h': [] } }, files, [{ path: 'pins.h', follows: 'the schematic' }])).toThrow(/toolchain/);
    expect(() => renameFiles(null, files, [{ path: 'pins.h', follows: 'the schematic' }])).toThrow(/nothing to rename/);
  });

  it('reads the three answers prepareRename can give', () => {
    const text = 'int speed = 1;';
    expect(toPrepareRename(span(0, 4, 0, 9), text, at(0, 5))).toEqual({ line: 1, column: 5, endLine: 1, endColumn: 10, placeholder: 'speed' });
    expect(toPrepareRename({ range: span(0, 4, 0, 9), placeholder: 'speed' }, text, at(0, 5))).toMatchObject({ placeholder: 'speed' });
    expect(toPrepareRename({ defaultBehavior: true }, text, at(0, 6))).toMatchObject({ column: 5, placeholder: 'speed' });
    expect(toPrepareRename(null, text, at(0, 0))).toBeNull();
  });
});
