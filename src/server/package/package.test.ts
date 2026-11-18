import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { ARCHIVE_EXTENSION, MANIFEST_NAME, OLD_MANIFEST_NAME, type Manifest } from '@core/package';
import { createProject } from '@core/project';
import { ProjectStore } from '../store';
import { unzip, zip } from './archive';

const temp: string[] = [];
const dataDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-studio-package-'));
  temp.push(dir);
  return dir;
};
afterAll(() => temp.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const controller = BUILTIN_CATALOG.find((m) => m.programmable)!;
const servo = BUILTIN_CATALOG.find((m) => m.category === 'motor')!;
const STEP = `${'c'.repeat(32)}.step`;

/** A store with a small robot in it: a board with a program, a motor, a custom part made from an imported model. */
function robot(dir = dataDir()): ProjectStore {
  const store = new ProjectStore(dir);
  store.newProject('Rover', 'test');
  const u1 = store.dispatch({ type: 'part.add', moduleId: controller.id }, 'test').id as string;
  store.dispatch({ type: 'part.add', moduleId: servo.id }, 'test');
  store.dispatch({ type: 'firmware.write', partId: u1, path: 'main.ino', content: 'void setup() {}\n' }, 'test');
  store.dispatch({ type: 'firmware.write', partId: u1, path: 'lib/gait.h', content: '#pragma once\n' }, 'test');
  store.putAsset(STEP, Buffer.from('ISO-10303-21;'));
  store.dispatch({ type: 'module.define', module: { id: 'rover.plate', name: 'Plate', manufacturing: { process: 'cnc' }, geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 2] } }] }, solid: { features: [{ op: 'step', asset: STEP }] } } }, 'test');
  store.dispatch({ type: 'part.add', moduleId: 'rover.plate' }, 'test');
  store.flush();
  return store;
}

const files = (dir: string, under = ''): string[] =>
  readdirSync(join(dir, under), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(dir, `${under}${e.name}/`) : [`${under}${e.name}`])).sort();

describe('a zip archive', () => {
  it('reads back what was written, bytes and names', () => {
    const input = { 'a.txt': Buffer.from('hello hello hello'), 'dir/b.bin': Buffer.from([0, 255, 1, 254]), 'empty': Buffer.alloc(0) };
    const back = unzip(zip(input));
    expect(Object.keys(back)).toEqual(Object.keys(input));
    for (const [name, bytes] of Object.entries(input)) expect(back[name].equals(bytes)).toBe(true);
  });

  it('refuses what is not one, or is damaged', () => {
    expect(() => unzip(Buffer.from('not a zip at all, just text'))).toThrow(/Not a zip/);
    const data = zip({ 'a.txt': Buffer.from('hello hello hello hello') });
    data[37] ^= 0xff; // inside the packed bytes: after the 30 bytes of the header and the 5 of the name
    expect(() => unzip(data)).toThrow();
  });
});

describe('a project on disk', () => {
  it('is a folder in the standard layout, named by its manifest', () => {
    const store = robot();
    expect(store.filePath).toBe(join(store.folderPath, MANIFEST_NAME));
    expect(files(store.folderPath)).toEqual([
      `assets/models/${STEP}`,
      'code/U1/lib/gait.h',
      'code/U1/main.ino',
      'controls/controls.json',
      'custom/rover.plate.json',
      'electrical/pcb/board.json',
      'electrical/schematic/nets.json',
      'electrical/schematic/sheet.json',
      `library/${controller.category}/${controller.id}.json`,
      `library/${servo.category}/${servo.id}.json`,
      'mechanical/assembly.json',
      'mechanical/mates.json',
      MANIFEST_NAME,
    ].sort());
    const manifest: Manifest = JSON.parse(readFileSync(store.filePath, 'utf8'));
    expect(manifest.project.name).toBe('Rover');
    // The manifest names every file of the folder, and nothing else.
    expect([...manifest.files.map((f) => f.path), MANIFEST_NAME].sort()).toEqual(files(store.folderPath));
    expect(readFileSync(join(store.folderPath, 'code/U1/main.ino'), 'utf8')).toBe('void setup() {}\n');
  });

  it('opens again as the same project', () => {
    const dir = dataDir();
    const before = robot(dir).project;
    const again = new ProjectStore(dir);
    expect(again.project).toEqual(before);
    expect(again.fresh).toBe(false);
  });

  it('writes only what changed, removes what is gone, and leaves what is not its own', () => {
    const store = robot();
    const dir = store.folderPath;
    writeFileSync(join(dir, 'README.md'), 'mine');
    mkdirSync(join(dir, 'code/U1/notes'));
    writeFileSync(join(dir, 'code/U1/notes/todo.txt'), 'mine too');
    writeFileSync(join(dir, 'mechanical/mates.json'), 'touched by hand: a save that rewrote every file would put it right');

    store.dispatch({ type: 'firmware.remove', partId: 'U1', path: 'lib/gait.h' }, 'test');
    store.flush();
    expect(existsSync(join(dir, 'code/U1/lib'))).toBe(false); // the file, and the folder it left empty
    expect(readFileSync(join(dir, 'mechanical/mates.json'), 'utf8')).toMatch(/touched by hand/);
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toBe('mine');

    store.dispatch({ type: 'firmware.remove', partId: 'U1', path: 'main.ino' }, 'test');
    store.flush();
    expect(files(dir).filter((f) => f.startsWith('code/'))).toEqual(['code/U1/notes/todo.txt']);
    // The model of a part is never deleted with it: an undo would need it back.
    store.dispatch({ type: 'part.remove', ids: store.project.parts.filter((p) => p.moduleId === 'rover.plate').map((p) => p.id) }, 'test');
    store.dispatch({ type: 'module.remove', id: 'rover.plate' }, 'test');
    store.flush();
    expect(existsSync(join(dir, 'custom'))).toBe(false);
    expect(existsSync(join(dir, 'assets/models', STEP))).toBe(true);
  });

  it('keeps a part\'s picture as a file of its own, reads it back, and removes it when the picture goes', () => {
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';
    const store = robot();
    const dir = store.folderPath;
    store.dispatch({ type: 'schematic.appearance.set', target: { kind: 'part', id: 'U1' }, appearance: { icon: 'board', imageDataUrl: `data:image/png;base64,${PNG}` } }, 'test');
    store.flush();
    const path = 'electrical/schematic/pictures/part-U1.png';
    expect(readFileSync(join(dir, path)).equals(Buffer.from(PNG, 'base64'))).toBe(true);
    const sheet = readFileSync(join(dir, 'electrical/schematic/sheet.json'), 'utf8');
    expect(sheet).toContain(`"image": "${path}"`);
    expect(sheet).not.toContain('base64');
    expect(store.listing().files.find((file) => file.path === path)).toMatchObject({ holds: 'image', kind: 'picture', id: 'part:U1', bytes: Buffer.from(PNG, 'base64').length });
    expect(new ProjectStore(store.dataDir).project).toEqual(store.project);
    // An archive carries it, too.
    const archive = join(dataDir(), 'Rover.robotstudio');
    store.exportArchive(archive);
    expect(Object.keys(unzip(readFileSync(archive)))).toContain(path);
    store.dispatch({ type: 'schematic.appearance.set', target: { kind: 'part', id: 'U1' }, appearance: null }, 'test');
    store.flush();
    expect(existsSync(join(dir, 'electrical/schematic/pictures'))).toBe(false);
  });

  it('travels as one .robotstudio file, with everything in it', () => {
    const from = robot();
    const archive = join(dataDir(), `Rover${ARCHIVE_EXTENSION}`);
    const out = from.exportArchive(archive);
    expect(out.missing).toEqual([]);
    expect(Object.keys(unzip(readFileSync(archive)))[0]).toBe(MANIFEST_NAME);

    const to = new ProjectStore(dataDir());
    to.openFile(archive, 'test');
    expect(to.project).toEqual(from.project);
    expect(to.folderPath).toBe(join(to.projectsDir, 'rover'));
    expect(to.filePath).toBe(join(to.projectsDir, 'rover', 'project.rsproj'));
    expect(Buffer.from(to.asset(STEP)!).toString()).toBe('ISO-10303-21;');
    // Opened by its folder or by its manifest, it is the same project.
    const third = new ProjectStore(dataDir());
    third.openFile(to.folderPath, 'test');
    expect(third.filePath).toBe(to.filePath);
  });

  it('tells an export from a project file by what it holds, not by its name', () => {
    const from = robot();
    // An export of a robot called "project" is project.robotstudio — the old manifest's name.
    const archive = join(dataDir(), 'project.robotstudio');
    from.exportArchive(archive);
    const to = new ProjectStore(dataDir());
    to.openFile(archive, 'test');
    expect(to.project).toEqual(from.project);
    expect(to.folderPath).toBe(join(to.projectsDir, 'project'));
    // A project file under a name of its own is refused with what to do; a folder's file opens whatever it is called.
    const renamed = join(dataDir(), 'rover.rsproj');
    writeFileSync(renamed, readFileSync(from.filePath));
    expect(() => to.openFile(renamed, 'test')).toThrow(/has to be called project\.rsproj/);
    const text = join(dataDir(), 'notes.robotstudio');
    writeFileSync(text, 'hello');
    expect(() => to.openFile(text, 'test')).toThrow(/not a Robot Studio project/);
  });

  it('opens a package written before 2026-11-18 and gives its project file the new name, remembered and listed', () => {
    const dir = dataDir();
    const old = robot(dir);
    const folder = old.folderPath;
    renameSync(old.filePath, join(folder, OLD_MANIFEST_NAME));
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ lastFile: join(folder, OLD_MANIFEST_NAME) }));

    const store = new ProjectStore(dir);
    expect(store.project).toEqual(old.project);
    expect(existsSync(join(folder, MANIFEST_NAME))).toBe(true);
    expect(existsSync(join(folder, OLD_MANIFEST_NAME))).toBe(false);
    expect(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).lastFile).toBe(join(folder, MANIFEST_NAME));
    expect(files(folder)).toEqual([...store.listing().files.map((f) => f.path)].sort());

    // Remembered by the old name after the folder was renamed elsewhere, it still opens.
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ lastFile: join(folder, OLD_MANIFEST_NAME) }));
    expect(new ProjectStore(dir).folderPath).toBe(folder);

    // An export from before: a .robotstudio.zip with project.robotstudio inside — here in a folder of its own, as Explorer zips one.
    const now = unzip(readFileSync(store.exportArchive(join(dataDir(), `now${ARCHIVE_EXTENSION}`)).path));
    const archive = join(dataDir(), 'Rover.robotstudio.zip');
    writeFileSync(archive, zip(Object.fromEntries(Object.entries(now).map(([name, bytes]) => [`Rover/${name === MANIFEST_NAME ? OLD_MANIFEST_NAME : name}`, bytes]))));
    const other = new ProjectStore(dataDir());
    other.openFile(archive, 'test');
    expect(other.project).toEqual(old.project);
    expect(other.folderPath).toBe(join(other.projectsDir, 'rover'));
    expect(existsSync(other.filePath)).toBe(true);
    expect(existsSync(join(other.folderPath, OLD_MANIFEST_NAME))).toBe(false);
  });

  it('brings the standard parts this app does not have', () => {
    const from = new ProjectStore(dataDir());
    from.defineLibraryModule({ id: 'mine.bracket', name: 'My bracket', category: 'structure', geometry: { primitives: [{ shape: { type: 'box', size: [5, 5, 5] } }] } });
    from.newProject('Carrier', 'test');
    from.dispatch({ type: 'part.add', moduleId: 'mine.bracket' }, 'test');
    const archive = join(dataDir(), 'carrier.robotstudio');
    from.exportArchive(archive);

    const dir = dataDir();
    const to = new ProjectStore(dir);
    expect(to.libraryLookup('mine.bracket')).toBeUndefined();
    to.openFile(archive, 'test');
    expect(to.lookup('mine.bracket')?.name).toBe('My bracket');
    expect(to.catalog.some((m) => m.id === 'mine.bracket')).toBe(true);
    // It stays with the project through a save and a restart.
    to.dispatch({ type: 'project.meta', description: 'saved again' }, 'test');
    to.flush();
    expect(new ProjectStore(dir).lookup('mine.bracket')?.name).toBe('My bracket');
  });

  it('converts a project from before packages beside it, and leaves the old file alone', () => {
    const dir = dataDir();
    const old = { ...createProject('Old robot'), parts: [{ id: 'M1', moduleId: servo.id, name: 'Motor', position: [1, 2, 3], rotation: [0, 0, 0] }], customModules: [{ id: 'old.part', name: 'Old part', geometry: { primitives: [{ shape: { type: 'sphere', radius: 2 } }] }, solid: { features: [{ op: 'step', asset: STEP }] } }] };
    mkdirSync(join(dir, 'projects'), { recursive: true });
    mkdirSync(join(dir, 'assets'));
    const file = join(dir, 'projects', 'old-robot.rsproj');
    writeFileSync(file, JSON.stringify(old));
    writeFileSync(join(dir, 'assets', STEP), 'kept in the app, before');
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ lastFile: file }));

    const store = new ProjectStore(dir);
    expect(store.project.name).toBe('Old robot');
    expect(store.filePath).toBe(join(dir, 'projects', 'old-robot', MANIFEST_NAME));
    expect(existsSync(store.filePath)).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8')).name).toBe('Old robot');
    // The model it kept in the app's own folder is now with the project.
    expect(readFileSync(join(store.folderPath, 'assets/models', STEP), 'utf8')).toBe('kept in the app, before');
    expect(new ProjectStore(dir).filePath).toBe(store.filePath);
  });

  it('never saves an empty project over one it could not read', () => {
    const dir = dataDir();
    const broken = robot(dir).filePath;
    writeFileSync(broken, '{ not json');
    const store = new ProjectStore(dir);
    expect(store.project.parts).toEqual([]);
    expect(store.filePath).not.toBe(broken);
    store.dispatch({ type: 'project.meta', name: 'Started again' }, 'test');
    store.flush();
    expect(readFileSync(broken, 'utf8')).toBe('{ not json');
  });

  it('refuses an archive that reaches outside its folder, and half a project', () => {
    const store = new ProjectStore(dataDir());
    const evil = join(dataDir(), 'evil.zip');
    writeFileSync(evil, zip({ [MANIFEST_NAME]: Buffer.from('{}'), '../../escaped.txt': Buffer.from('x') }));
    expect(() => store.openFile(evil, 'test')).toThrow(/not a path inside/);
    expect(readdirSync(store.projectsDir)).toEqual([]);

    const other = join(dataDir(), 'photos.zip');
    writeFileSync(other, zip({ 'a.jpg': Buffer.from('x') }));
    expect(() => store.openFile(other, 'test')).toThrow(/not an exported Robot Studio project/);

    // An archive of half a project is refused, and what was unpacked of it is taken away again.
    const full = robot();
    const half = unzip(readFileSync(full.exportArchive(join(dataDir(), 'full.zip')).path));
    delete half['mechanical/mates.json'];
    const halfZip = join(dataDir(), 'half.robotstudio.zip');
    writeFileSync(halfZip, zip(half));
    expect(() => store.openFile(halfZip, 'test')).toThrow(/incomplete.*mechanical\/mates\.json/);
    expect(readdirSync(store.projectsDir)).toEqual([]);

    const whole = robot();
    rmSync(join(whole.folderPath, 'mechanical/assembly.json'));
    expect(() => store.openFile(whole.filePath, 'test')).toThrow(/incomplete.*mechanical\/assembly\.json/);
    expect(store.project.parts).toEqual([]);
  });

  it('gives every new project a folder of its own, also two of one name', () => {
    const store = new ProjectStore(dataDir());
    const first = store.newProject('Twin', 'test');
    const second = store.newProject('Twin', 'test');
    const third = store.newProject('Twin', 'test');
    expect(new Set([first, second, third]).size).toBe(3);
    expect(first).toBe(join(store.projectsDir, 'twin', MANIFEST_NAME));
  });

  it('lists itself for the Project place, as it would be saved now', () => {
    const store = robot();
    const listing = store.listing();
    expect(listing.folder).toBe(store.folderPath);
    expect(listing.files[0]).toMatchObject({ path: MANIFEST_NAME, kind: 'manifest', title: 'Rover' });
    expect(listing.files.find((f) => f.path === 'code/U1/main.ino')).toMatchObject({ kind: 'code', bytes: 16, controller: 'U1' });
    expect(listing.files.find((f) => f.kind === 'model')?.bytes).toBe(13);
    expect(store.fileText('code/U1/main.ino')).toBe('void setup() {}\n');
    expect(store.fileText(`assets/models/${STEP}`)).toBeNull();
    expect(() => store.fileText('../state.json')).toThrow(/not a file of this project/);
  });
});
