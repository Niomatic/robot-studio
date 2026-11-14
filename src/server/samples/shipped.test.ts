import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MANIFEST_NAME, type Manifest } from '@core/package';
import { HEXAPOD } from '@core/samples/hexapod';
import { localEda } from '../eda/Eda';
import { localKernel } from '../kernel/Kernel';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { SampleService } from './SampleService';

/**
 * The sample the app opens is a package in `samples/` — data, not code. It is written from
 * the robot's code by `npm run samples` (this file, told to write); run as a test, this
 * file says when the two have drifted apart.
 */

const shipped = join(process.cwd(), 'samples', HEXAPOD.id);
const writing = !!process.env.ROBOT_STUDIO_WRITE_SAMPLES;
/** A sample has one identity, however often it is written. */
const FIXED = '2026-11-14T00:00:00.000Z';
const BOARD = 'electrical/pcb/board.json';

let dataDir: string;
let store: ProjectStore;
let built: string;

const files = (dir: string, under = ''): string[] =>
  readdirSync(join(dir, under), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(dir, `${under}${e.name}/`) : [`${under}${e.name}`])).sort();

/** The copper is the autorouter's answer, which is only promised to be good, not to be the same on every machine. */
const board = (dir: string) => ({ ...JSON.parse(readFileSync(join(dir, BOARD), 'utf8')).pcb, traces: null, vias: null });
const manifest = (dir: string): Manifest => {
  const m: Manifest = JSON.parse(readFileSync(join(dir, MANIFEST_NAME), 'utf8'));
  return { ...m, files: m.files.map((f) => (f.path === BOARD ? { ...f, summary: '' } : f)) };
};

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-samples-'));
  store = new ProjectStore(dataDir);
  const samples = new SampleService(store, new SolidService(store, localKernel, dataDir), localEda);
  const project = await samples.buildHexapod();
  store.adopt({ ...project, id: `sample-${HEXAPOD.id}`, createdAt: FIXED, updatedAt: FIXED }, 'test');
  built = store.folderPath;
  if (writing) {
    rmSync(shipped, { recursive: true, force: true });
    cpSync(built, shipped, { recursive: true });
    console.log(`wrote ${files(shipped).length} files to ${shipped}`);
  }
}, 240_000);

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe('the shipped hexapod', () => {
  it('is the robot its code builds — run "npm run samples" after changing it', () => {
    expect(existsSync(join(shipped, MANIFEST_NAME)), `${shipped} is missing: run "npm run samples"`).toBe(true);
    expect(files(shipped)).toEqual(files(built));
    expect(manifest(shipped)).toEqual(manifest(built));
    expect(board(shipped)).toEqual(board(built));
    for (const file of files(built)) {
      if (file === BOARD || file === MANIFEST_NAME) continue;
      expect(readFileSync(join(shipped, file), 'utf8') === readFileSync(join(built, file), 'utf8'), `${file} differs from what the code builds: run "npm run samples"`).toBe(true);
    }
  });

  it('opens from its package as a project of its own, the same robot', async () => {
    const samples = new SampleService(store, new SolidService(store, localKernel, dataDir), localEda);
    expect(samples.list()).toContainEqual({ id: HEXAPOD.id, name: HEXAPOD.name, description: HEXAPOD.description });
    const generated = store.project;
    const opened = await samples.open(HEXAPOD.id, 'test');
    expect(opened.parts).toBe(generated.parts.length);
    expect(store.folderPath.startsWith(store.projectsDir)).toBe(true);
    expect(store.project.id).not.toBe(generated.id);
    // Everything but its identity and its copper is what the code builds.
    const same = ({ id: _id, createdAt: _c, updatedAt: _u, pcb, ...rest }: typeof generated) => ({ ...rest, pcb: { ...pcb, traces: null, vias: null } });
    // As JSON tells it: a file does not keep the sign of a zero.
    expect(same(store.project)).toEqual(JSON.parse(JSON.stringify(same(generated))));
    expect(store.project.pcb.traces.length).toBeGreaterThan(0);
    // The sample itself was not touched by being opened.
    expect(JSON.parse(readFileSync(join(shipped, MANIFEST_NAME), 'utf8')).project.id).toBe(`sample-${HEXAPOD.id}`);
  });
});
