import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BoardService } from '../board/BoardService';
import { localEda } from '../eda/Eda';
import { FirmwareService } from '../firmware/FirmwareService';
import { localKernel } from '../kernel/Kernel';
import { DrawingService } from '../solids/DrawingService';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { BuildService } from './BuildService';

// Each export runs the CAD kernel and the EDA core: seconds, more when the whole suite runs at once.
/**
 * The build folder written for real: a printed solid through the kernel, a board through
 * the EDA core, the shopping list, a controller's sketch — and the rules that keep it from
 * writing over anybody's files.
 */

let dataDir: string;
let store: ProjectStore;
let build: BuildService;
let bracket: string;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-build-'));
  store = new ProjectStore(dataDir);
  store.newProject('Build Bot', 'test');
  const solids = new SolidService(store, localKernel, dataDir);
  const board = new BoardService(store, localEda, solids.exportsDir);
  build = new BuildService(store, solids, board, new FirmwareService(store, dataDir), solids.exportsDir, new DrawingService(store, localKernel, solids));

  await solids.defineModule({ id: 'test.bracket', name: 'Bracket', solid: { features: [{ op: 'box', size: [20, 10, 4] }] }, manufacturing: { process: '3d-print', material: 'PETG', fill: 0.6 } }, 'test');
  bracket = store.dispatch({ type: 'part.add', moduleId: 'test.bracket' }, 'test').id as string;
  store.dispatch({ type: 'part.add', moduleId: 'test.bracket' }, 'test');
  const nano = store.dispatch({ type: 'part.add', moduleId: 'controller.arduino-nano' }, 'test').id as string;
  const servo = store.dispatch({ type: 'part.add', moduleId: 'motor.servo.ds3218' }, 'test').id as string;
  store.dispatch({ type: 'net.connect', name: 'SERVO', pins: [{ partId: nano, pinId: 'D9' }, { partId: servo, pinId: 'SIG' }] }, 'test');
  store.dispatch({ type: 'firmware.write', partId: nano, path: 'main.ino', content: '#include "pins.h"\nvoid setup() {}\nvoid loop() {}\n' }, 'test');
  store.dispatch({ type: 'pcb.place', partId: nano, x: 30, y: 20, rotation: 0 }, 'test');
}, 120_000);

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe('the build folder', () => {
  it('writes every step in its own numbered folder', async () => {
    const done = await build.export();
    const folder = join(dataDir, 'exports', 'build-bot-build');
    expect(done.folder).toBe(folder);
    const paths = done.files.map((f) => f.path);
    for (const path of [
      '2-make/3d-print/bracket_x2.stl',
      '2-make/3d-print/bracket_x2.3mf',
      '2-make/3d-print/bracket_x2.step',
      '2-make/3d-print/bracket_x2-drawing.pdf',
      '2-make/boards/pcb1-main-board/fabrication/build-bot-pcb1-gerbers.zip',
      '2-make/boards/pcb1-main-board/fabrication/stackup.json',
      '2-make/boards/pcb1-main-board/assembly/bom.csv',
      '2-make/boards/pcb1-main-board/assembly/positions.csv',
      '2-make/boards/pcb1-main-board/assembly/assembly-guide.html',
      '2-make/boards/pcb1-main-board/main-board.kicad_pcb',
      '1-buy/shopping-list.pdf',
      '1-buy/shopping-list.csv',
      '4-assemble/assembly.txt',
      'README.txt',
    ])
      expect(paths).toContain(path);
    expect(paths.some((p) => /^2-make\/boards\/pcb1-[a-z-]+\/fabrication\/gerbers\//.test(p))).toBe(true);
    // Each board has what is checked before it goes into the robot, beside what it is made and soldered from.
    expect(paths.some((p) => /^2-make\/boards\/pcb1-[a-z-]+\/test\/bring-up\.txt$/.test(p))).toBe(true);
    expect(paths.some((p) => /^2-make\/boards\/pcb1-[a-z-]+\/assembly\/positions\.csv$/.test(p))).toBe(true);
    const sketch = paths.find((p) => p.endsWith('/main/main.ino'))!;
    expect(sketch).toMatch(/^3-program\/U\d+-arduino-nano\/main\/main\.ino$/);
    expect(readFileSync(join(folder, sketch.replace('main.ino', 'pins.h')), 'utf8')).toContain('9'); // the servo's pin, from the wiring
    expect(readFileSync(join(folder, '1-buy/shopping-list.pdf'), 'latin1').startsWith('%PDF-1.4')).toBe(true);
    expect(readFileSync(join(folder, '2-make/3d-print/bracket_x2.step'), 'utf8')).toContain('ISO-10303-21');
    // The part's drawing goes with its solid: what a workshop is handed.
    expect(readFileSync(join(folder, '2-make/3d-print/bracket_x2-drawing.pdf'), 'latin1').startsWith('%PDF-1.4')).toBe(true);
    // Nothing was compiled, so only sources went in — and it says so.
    expect(done.warnings.some((w) => /not been compiled/.test(w))).toBe(true);
    expect(JSON.parse(readFileSync(join(folder, 'build.json'), 'utf8')).files.length).toBe(done.files.length);
  }, 120_000);

  it('takes away what it wrote before and is no longer part of the build, and nothing else', async () => {
    const folder = build.state.folder;
    writeFileSync(join(folder, '2-make', 'my-notes.txt'), 'mine');
    store.dispatch({ type: 'part.remove', ids: [bracket] }, 'test');
    const done = await build.export(['make']);
    expect(done.files.map((f) => f.path)).toContain('2-make/3d-print/bracket_x1.stl');
    expect(existsSync(join(folder, '2-make/3d-print/bracket_x2.stl'))).toBe(false);
    expect(existsSync(join(folder, '2-make/my-notes.txt'))).toBe(true);
    // The other steps stay in the manifest as they were written.
    expect(done.files.some((f) => f.path === '1-buy/shopping-list.csv')).toBe(true);
  }, 120_000);

  it('keeps a one-off shopping list export separate and reveals its exact folder', async () => {
    const before = build.state;
    const destination = join(dataDir, 'shopping list');
    mkdirSync(destination);
    const done = await build.export(['buy'], destination, { rememberDestination: false });
    const folder = build.shoppingListFolder(done.folder);
    expect(folder).toBe(join(destination, 'build-bot-build', '1-buy'));
    expect(existsSync(join(folder, 'shopping-list.pdf'))).toBe(true);
    expect(existsSync(join(folder, 'shopping-list.csv'))).toBe(true);
    expect(build.state).toEqual(before);
    expect(() => build.shoppingListFolder(join(destination, 'unrelated'))).toThrow(/not the destination/);
  });

  it('never writes into a folder that holds files it did not write', async () => {
    const parent = join(dataDir, 'elsewhere');
    mkdirSync(join(parent, 'build-bot-build'), { recursive: true });
    writeFileSync(join(parent, 'build-bot-build', 'thesis.docx'), 'not ours');
    await expect(build.export(['buy'], parent)).rejects.toThrow(/did not write/);
    expect(() => build.choose('relative/folder')).toThrow(/not an existing folder/);
  }, 120_000);

  it('keeps a folder it failed to finish as its own, so the next export can still write into it', async () => {
    const solids = new SolidService(store, localKernel, dataDir);
    const broken = { fabricationFiles: () => Promise.reject(new Error('The EDA core is not installed')) } as unknown as BoardService;
    const half = new BuildService(store, solids, broken, new FirmwareService(store, dataDir), join(dataDir, 'half'), new DrawingService(store, localKernel, solids));
    await expect(half.export(['make', 'program'])).rejects.toThrow(/EDA core/);
    const manifest = JSON.parse(readFileSync(join(half.state.folder, 'build.json'), 'utf8'));
    expect(manifest.files.map((f: { path: string }) => f.path)).toContain('2-make/3d-print/bracket_x1.stl');
    expect((await half.export(['buy'])).files.length).toBeGreaterThan(0);
  }, 120_000);
});
