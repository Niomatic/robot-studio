import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { BoardFiles } from '../board/BoardFiles';
import { BoardService } from '../board/BoardService';
import { localEda } from '../eda/Eda';
import { ProjectStore } from '../store';
import { KicadService } from './KicadService';
import { electricalFixture } from './fixture';
import { locateKicad } from './locator';

/** The names a zip's central directory lists. */
function zipNames(bytes: Buffer): string[] {
  const names: string[] = [];
  for (let at = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])), offset = bytes.readUInt32LE(at + 16), count = bytes.readUInt16LE(at + 10); count-- > 0;) {
    const length = bytes.readUInt16LE(offset + 28), extra = bytes.readUInt16LE(offset + 30), comment = bytes.readUInt16LE(offset + 32);
    names.push(bytes.toString('utf8', offset + 46, offset + 46 + length));
    offset += 46 + length + extra + comment;
  }
  return names;
}

it('writes a board in each format it is made from, by KiCad, where it is asked to go (brief 211)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-board-files-')), store = new ProjectStore(join(folder, 'data'));
  store.project = electricalFixture();
  const kicad = new KicadService(store, localEda, join(folder, 'exports'));
  const files = new BoardFiles(store, new BoardService(store, localEda, join(folder, 'exports')), kicad);
  try {
    const out = (name: string) => join(folder, name);
    await files.write(undefined, 'gerber', out('board-gerbers.zip'));
    const gerbers = zipNames(readFileSync(out('board-gerbers.zip')));
    expect(gerbers.some((n) => /\.gbr$/i.test(n) && /F_Cu/.test(n)), gerbers.join(', ')).toBe(true);
    expect(gerbers.some((n) => /Edge_Cuts/.test(n))).toBe(true);
    expect(gerbers.some((n) => /\.drl$/i.test(n))).toBe(true);

    await files.write(undefined, 'odb', out('board-odb.zip'));
    expect(readFileSync(out('board-odb.zip')).subarray(0, 2).toString('ascii')).toBe('PK');
    await files.write(undefined, 'ipc2581', out('board.xml'));
    expect(readFileSync(out('board.xml'), 'utf8')).toMatch(/<IPC-2581[^>]*revision="C"/);
    await files.write(undefined, 'netlist', out('board.d356'));
    expect(readFileSync(out('board.d356'), 'ascii')).toMatch(/^P\s+JOB/m);
    // The KiCad project — what Altium Designer's Import Wizard and every other EDA program open.
    await files.write(undefined, 'kicad', out('board-kicad.zip'));
    const project = zipNames(readFileSync(out('board-kicad.zip')));
    for (const ext of ['.kicad_pcb', '.kicad_pro']) expect(project.some((n) => n.endsWith(ext)), `${ext} in ${project.join(', ')}`).toBe(true);
    // Assembly: the parts list and where each part sits, with or without KiCad — and the guide of what goes where (brief 214).
    await files.write(undefined, 'assembly', out('board-assembly.zip'));
    expect(zipNames(readFileSync(out('board-assembly.zip')))).toEqual(['bom.csv', 'positions.csv', 'assembly-guide.html']);
    // Never a format a board is not made from.
    await expect(files.write(undefined, 'step' as never, out('board.step'))).rejects.toThrow(/not a board's format/);
  } finally { kicad.close(); }
}, 300_000);
