import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '../catalog';
import { createProject, normalizeProject } from '../project';
import type { ModuleDef, Project } from '../types';
import { MANIFEST_NAME, checkPath, fileName, packProject, readManifest, toJson, unpackProject, type Package } from './index';

const servo = BUILTIN_CATALOG.find((m) => m.category === 'motor')!;
const board = BUILTIN_CATALOG.find((m) => m.programmable)!;

const made: ModuleDef = {
  id: 'robot.plate',
  name: 'Plate',
  domain: 'mechanical',
  category: 'custom',
  specs: { source_file: 'plate.step' },
  geometry: { primitives: [{ shape: { type: 'box', size: [40, 40, 3] } }] },
  source: 'project',
  manufacturing: { process: '3d-print', material: 'PETG' },
  solid: { features: [{ op: 'step', asset: 'a'.repeat(32) + '.step' }] },
};
/** Defined in the project, but bought: it is kept with the library. */
const bought: ModuleDef = { id: 'vendor.clamp', name: 'Clamp', domain: 'mechanical', category: 'structure', specs: {}, geometry: { primitives: [{ shape: { type: 'sphere', radius: 4 } }] }, source: 'project' };

/** A project with something in every corner, and things this version does not know. */
function sample(): Project {
  const p = createProject('Test robot');
  Object.assign(p, {
    description: 'Round trip',
    customModules: [made, bought],
    assemblies: [{ id: 'A1', name: 'Body' }],
    parts: [
      { id: 'U1', moduleId: board.id, name: 'Brain', assemblyId: 'A1', position: [1, 2, 3], rotation: [0, 0, 90], schematic: { x: 10, y: 20 }, build: { port: 'COM7' }, futureField: { kept: true } },
      { id: 'W1', moduleId: 'wire.single.22awg', name: 'Lead', position: [0, 0, 0], rotation: [0, 0, 0], route: [{ partId: 'U1', at: [0, 0, 0] }, { partId: 'M1', at: [1, 1, 1] }], length: 120 },
      { id: 'M1', moduleId: servo.id, name: 'Hip', position: [0, 0, 0], rotation: [0, 0, 0] },
      { id: 'P1', moduleId: made.id, name: 'Plate', position: [0, 0, 0], rotation: [0, 0, 0], group: 'cover' },
    ],
    nets: [{ id: 'N1', name: 'SIG', nodes: [{ partId: 'U1', pinId: 'D1' }, { partId: 'M1', pinId: 'SIG' }] }],
    mates: [{ id: 'MT1', a: { partId: 'P1', portId: 'top' }, b: { partId: 'M1', portId: 'mount' }, offset: 0, flip: false, angle: 0, joint: { type: 'revolute', name: 'Hip', min: -45, max: 45, value: 0 } }],
    motions: [
      { id: 'MO2', name: 'Wave', loop: false, keyframes: [{ at: 0, joints: { MT1: 0 } }, { at: 1.5, joints: { MT1: 30 } }] },
      { id: 'MO1', name: 'Nod', loop: true, keyframes: [{ at: 0, joints: { MT1: 0 } }] },
    ],
    controls: [{ id: 'C1', input: 'key:KeyW', action: { kind: 'stop' } }],
    connections: [{ id: 'CN1', name: 'Wi-Fi', kind: 'wifi' }],
    firmware: [
      { partId: 'U1', path: 'main.ino', content: 'void setup() {}\r\n\tvoid loop() {}\n' },
      { partId: 'U1', path: 'lib/gait.h', content: '' },
    ],
    futureKey: [1, 2, 3],
  });
  p.pcb = { width: 60, height: 40, placements: { U1: { x: 10, y: 10, rotation: 0, side: 'top' } }, traces: [{ id: 'T1', netId: 'N1', layer: 'top', width: 0.3, points: [[1, 2], [3, 4]] }], vias: [] };
  return p;
}

const pack = (project: Project) => packProject({ project, library: [servo, board], generator: 'test' });
const unpack = (pkg: Package) => unpackProject(readManifest(toJson(pkg.manifest)), (path) => {
  if (!(path in pkg.texts)) throw new Error('missing');
  return pkg.texts[path];
});

describe('the project package', () => {
  it('gives the project back exactly: every slice, their order, and what it does not know', () => {
    const project = sample();
    const back = unpack(pack(project));
    // Where a module comes from is not stored: the reader knows it from where the file was.
    const stored = { ...project, customModules: project.customModules.map(({ source: _source, ...m }) => m) };
    expect(back.project).toEqual(JSON.parse(JSON.stringify(stored)));
    expect(normalizeProject(back.project).customModules.map((m) => m.source)).toEqual(['project', 'project']);
    expect((back.project.parts as { id: string }[]).map((p) => p.id)).toEqual(['U1', 'W1', 'M1', 'P1']);
    expect((back.project.motions as { id: string }[]).map((m) => m.id)).toEqual(['MO2', 'MO1']);
    // And it is still a project the app takes.
    expect(normalizeProject(back.project).firmware[0].content).toBe(project.firmware[0].content);
  });

  it('keeps each concern in its standard folder', () => {
    const { manifest, texts } = pack(sample());
    const paths = manifest.files.map((f) => f.path);
    expect(paths).toEqual([
      'mechanical/assembly.json',
      'mechanical/mates.json',
      'mechanical/wires.json',
      'mechanical/motions/MO2.json',
      'mechanical/motions/MO1.json',
      'electrical/schematic/nets.json',
      'electrical/schematic/sheet.json',
      'electrical/pcb/board.json',
      'code/targets.json',
      'code/U1/main.ino',
      'code/U1/lib/gait.h',
      'controls/controls.json',
      'controls/connections.json',
      'custom/robot.plate.json',
      'library/structure/vendor.clamp.json',
      `library/${servo.category}/${servo.id}.json`,
      `library/${board.category}/${board.id}.json`,
      `assets/models/${'a'.repeat(32)}.step`,
    ]);
    // A part is told once per concern, by its id.
    const assembly = JSON.parse(texts['mechanical/assembly.json']);
    expect(assembly.parts[0]).toEqual({ id: 'U1', moduleId: board.id, name: 'Brain', assemblyId: 'A1', position: [1, 2, 3], rotation: [0, 0, 90], futureField: { kept: true } });
    expect(JSON.parse(texts['mechanical/wires.json']).parts.W1.length).toBe(120);
    expect(JSON.parse(texts['electrical/schematic/sheet.json']).parts).toEqual({ U1: { schematic: { x: 10, y: 20 } } });
    expect(JSON.parse(texts['code/targets.json']).parts).toEqual({ U1: { build: { port: 'COM7' } } });
    // Source files are stored as they are.
    expect(texts['code/U1/main.ino']).toBe('void setup() {}\r\n\tvoid loop() {}\n');
    // What has no file of its own stays in the manifest.
    expect(manifest.settings).toEqual({ futureKey: [1, 2, 3] });
    expect(manifest.files.find((f) => f.kind === 'model')?.title).toBe('plate.step');
    expect(manifest.files.filter((f) => f.holds === 'module').map((f) => f.scope)).toEqual(['project', 'project', 'library', 'library']);
  });

  it('gives the library copies and the assets to whoever opens it', () => {
    const back = unpack(pack(sample()));
    expect((back.library as ModuleDef[]).map((m) => m.id)).toEqual([servo.id, board.id]);
    expect(back.assets).toEqual([`assets/models/${'a'.repeat(32)}.step`]);
  });

  it('an empty project still has the five files every project has', () => {
    const { manifest } = packProject({ project: createProject(), library: [], generator: 'test' });
    expect(manifest.files.map((f) => f.path)).toEqual(['mechanical/assembly.json', 'mechanical/mates.json', 'electrical/schematic/nets.json', 'electrical/pcb/board.json', 'controls/controls.json']);
  });

  it('writes JSON that reads back the same, with plain lists on one line', () => {
    const value = { a: [1, 2, 3], b: [[1, 2], [3, 4]], c: { d: 'x"y', e: null, f: undefined, g: [] }, h: [{ i: 1 }], j: {} };
    expect(JSON.parse(toJson(value))).toEqual(JSON.parse(JSON.stringify(value)));
    expect(toJson({ at: [1, 2, 3] })).toBe('{\n  "at": [1, 2, 3]\n}\n');
  });

  it('refuses what is not a package of this version, and never opens half a project', () => {
    const pkg = pack(sample());
    expect(() => readManifest('{')).toThrow(/not valid JSON/);
    expect(() => readManifest(JSON.stringify({ format: 'robot-studio/1' }))).toThrow(/Not a Robot Studio project/);
    expect(() => readManifest(toJson({ ...pkg.manifest, format: 'robot-studio-package/2' }))).toThrow(/newer Robot Studio/);
    expect(() => unpackProject({ ...pkg.manifest, files: [{ path: 'x.bin', holds: 'hologram' as never, kind: 'x', title: 'x' }] }, () => '')).toThrow(/does not know/);
    delete pkg.texts['mechanical/mates.json'];
    expect(() => unpack(pkg)).toThrow(/mechanical\/mates\.json/);
  });

  it('lets no path leave the project folder', () => {
    for (const bad of ['../x', '/x', 'a/../../x', 'C:/x', 'a\\b', 'a//b', '', 'a/./b', 'x:stream', 'a/b.', 5]) expect(() => checkPath(bad), String(bad)).toThrow(/not a path inside/);
    expect(checkPath('code/U1/lib/gait.h')).toBe('code/U1/lib/gait.h');
    const manifest = { ...pack(sample()).manifest, files: [{ path: '../../outside.json', holds: 'project', kind: 'data', title: 'x' }] };
    expect(() => readManifest(JSON.stringify(manifest))).toThrow(/not a path inside/);
    expect(MANIFEST_NAME).toBe('project.robotstudio');
  });

  it('gives two things that would be one file on some disk a file each', () => {
    const project = sample();
    project.firmware = [
      { partId: 'U1', path: 'main.ino', content: 'lower' },
      { partId: 'U1', path: 'Main.ino', content: 'upper' },
    ];
    const pkg = pack(project);
    expect(pkg.manifest.files.filter((f) => f.holds === 'code').map((f) => f.path)).toEqual(['code/U1/main.ino', 'code/U1/Main-2.ino']);
    expect(unpack(pkg).project.firmware).toEqual(project.firmware);
  });

  it('names files so that every system can write them', () => {
    expect(fileName('COM1')).toBe('_COM1');
    expect(fileName('nul.part')).toBe('_nul.part');
    expect(fileName('motor.servo.ds3218')).toBe('motor.servo.ds3218');
    expect(fileName('a/b:c')).toBe('a_b_c');
  });
});
