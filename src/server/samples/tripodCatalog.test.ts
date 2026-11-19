import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '@core/commands';
import { MANIFEST_NAME } from '@core/package';
import { createProject, makeLookup } from '@core/project';
import { HEXAPOD } from '@core/samples/hexapod';
import { TRIPOD, buildTripod, tripodModules } from '@core/samples/tripod';
import type { Project } from '@core/types';
import { localEda } from '../eda/Eda';
import { localKernel } from '../kernel/Kernel';
import { PackageFolder } from '../package/PackageFolder';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { SampleService } from './SampleService';

const shipped = resolve(process.cwd(), 'samples', TRIPOD.id);
const writing = !!process.env.ROBOT_STUDIO_WRITE_SAMPLES;
const FIXED = '2026-11-15T00:00:00.000Z';
let dataDir: string;
let store: ProjectStore;
let built: string;
let generated: Project;

const files = (dir: string, under = ''): string[] =>
  readdirSync(join(dir, under), { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(dir, `${under}${entry.name}/`) : [`${under}${entry.name}`]).sort();

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-tripod-catalog-'));
  store = new ProjectStore(dataDir);
  const solids = new SolidService(store, localKernel, dataDir);
  let project = createProject(TRIPOD.name);
  const run = (command: Command) => {
    const out = applyCommand(project, command, store.libraryLookup);
    project = out.project;
    return out.result;
  };
  for (const input of tripodModules()) run({ type: 'module.define', module: input.solid ? (await solids.prepare(input)).def : input });
  buildTripod(run, () => ({ project, lookup: makeLookup(project, store.libraryLookup) }));
  // Samples have one authored date, including symbol edit metadata stamped by normal commands.
  generated = { ...project, id: `sample-${TRIPOD.id}`, createdAt: FIXED, updatedAt: FIXED,
    parts: project.parts.map((part) => part.schematicEditedAt ? { ...part, schematicEditedAt: FIXED } : part),
  };
  store.adopt(generated, 'test');
  built = store.folderPath;
  if (writing) {
    if (dirname(shipped) !== resolve(process.cwd(), 'samples') || TRIPOD.id !== 'tripod-t2') throw new Error('The generated tripod package must stay in samples/tripod-t2.');
    rmSync(shipped, { recursive: true, force: true });
    cpSync(built, shipped, { recursive: true });
    console.log(`wrote ${files(shipped).length} files to ${shipped}`);
  }
}, 240_000);

afterAll(() => {
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
});

describe('the shipped Tripod T2 sample', () => {
  it('is the package its source builds — run "npm run samples -- tripod-t2" after changing it', () => {
    expect(existsSync(join(shipped, MANIFEST_NAME)), `${shipped} is missing: run "npm run samples -- tripod-t2"`).toBe(true);
    expect(files(shipped)).toEqual(files(built));
    for (const file of files(built)) {
      expect(readFileSync(join(shipped, file)).equals(readFileSync(join(built, file))), `${file} differs from what the tripod code builds`).toBe(true);
    }
  });

  it('discovers a newly installed package without restarting the sample service', () => {
    const catalogDir = join(dataDir, 'installed-samples');
    cpSync(join(process.cwd(), 'samples', HEXAPOD.id), join(catalogDir, HEXAPOD.id), { recursive: true });
    const samples = new SampleService(store, new SolidService(store, localKernel, dataDir), localEda, catalogDir);
    expect(samples.list().map((sample) => sample.id)).toEqual([HEXAPOD.id]);
    cpSync(shipped, join(catalogDir, TRIPOD.id), { recursive: true });
    expect(samples.list().map((sample) => sample.id)).toEqual([HEXAPOD.id, TRIPOD.id]);
  });

  it('is discovered beside H1 and opens as an independent copy without changing either sample', async () => {
    const samples = new SampleService(store, new SolidService(store, localKernel, dataDir), localEda);
    expect(samples.list()).toContainEqual({ id: TRIPOD.id, name: TRIPOD.name, description: TRIPOD.description });
    expect(samples.list()).toContainEqual({ id: HEXAPOD.id, name: HEXAPOD.name, description: HEXAPOD.description });
    expect(samples.list()[0].id).toBe(HEXAPOD.id);
    const h1Path = join(process.cwd(), 'samples', HEXAPOD.id, MANIFEST_NAME);
    const h1Before = readFileSync(h1Path);
    const t2Before = readFileSync(join(shipped, MANIFEST_NAME));
    const opened = await samples.open(TRIPOD.id, 'test');
    expect(opened.parts).toBe(generated.parts.length);
    expect(opened.name).toBe(TRIPOD.name);
    expect(store.project.id).not.toBe(generated.id);
    expect(store.folderPath.startsWith(store.projectsDir)).toBe(true);
    const same = ({ id: _id, createdAt: _created, updatedAt: _updated, ...rest }: Project) => rest;
    expect(same(store.project)).toEqual(JSON.parse(JSON.stringify(same(generated))));
    const copyFolder = store.folderPath;
    const copyId = store.project.id;
    // Without an explicit choice, the original first-run robot remains H1.
    await samples.open(undefined, 'test');
    expect(store.project.name).toBe(HEXAPOD.name);
    expect(store.folderPath).not.toBe(copyFolder);
    expect(new PackageFolder(copyFolder).manifest().project.id).toBe(copyId);
    expect(readFileSync(h1Path).equals(h1Before)).toBe(true);
    expect(readFileSync(join(shipped, MANIFEST_NAME)).equals(t2Before)).toBe(true);
  });
});
