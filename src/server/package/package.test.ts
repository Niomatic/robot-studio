import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { ARCHIVE_EXTENSION, MANIFEST_NAME, OLD_MANIFEST_NAME, packProject, type Manifest } from '@core/package';
import { createProject } from '@core/project';
import { ProjectStore } from '../store';
import { unzip, zip } from './archive';
import { capturePackageSnapshot } from './snapshot';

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

  it('carries manufacturing guides and their pictures through saves, archives, and project copies', () => {
    const from = robot();
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';
    const steps = [
      { op: 'mill' },
      { op: 'drill', guide: { kind: 'standard', id: 'drill-hole', details: [{
        phase: 2, text: 'Locate the drill from the marked face.',
        images: [{ alt: 'Marked face', dataUrl: `data:image/png;base64,${png}` }],
      }] } },
      { op: 'deburr', guide: { kind: 'custom', title: 'Finish the edge', frames: [{
        title: 'Identify the edge', description: 'The marked edge is the one to finish.',
        shapes: [{ type: 'line', x1: 60, y1: 120, x2: 260, y2: 120 }],
      }] } },
    ];
    from.dispatch({ type: 'module.making', id: 'rover.plate', steps }, 'test');
    from.flush();
    const standard = 'guides/rover.plate/step-2';
    const picture = `${standard}/images/phase-2-1.png`;
    expect(readFileSync(join(from.folderPath, picture))).toEqual(Buffer.from(png, 'base64'));
    expect(readFileSync(join(from.folderPath, standard, 'guide.json'), 'utf8')).toContain(picture);
    expect(new ProjectStore(from.dataDir).project.customModules[0].manufacturing?.steps).toEqual(steps);

    const archive = join(dataDir(), `Rover${ARCHIVE_EXTENSION}`);
    from.exportArchive(archive);
    const archived = unzip(readFileSync(archive));
    expect(archived[picture]).toEqual(Buffer.from(png, 'base64'));
    expect(archived['guides/rover.plate/step-3/guide.json'].toString()).toContain('Finish the edge');
    const to = new ProjectStore(dataDir());
    to.openFile(archive, 'test');
    expect(to.project.customModules[0].manufacturing?.steps).toEqual(steps);

    const copy = new ProjectStore(dataDir());
    copy.openCopy(to.folderPath, 'test');
    expect(copy.project.id).not.toBe(to.project.id);
    expect(copy.project.customModules[0].manufacturing?.steps).toEqual(steps);
    expect(readFileSync(join(copy.folderPath, picture))).toEqual(Buffer.from(png, 'base64'));
    copy.dispatch({ type: 'module.making', id: 'rover.plate', steps: [{ op: 'mill' }] }, 'test');
    copy.flush();
    expect(existsSync(join(copy.folderPath, 'guides'))).toBe(false);
    expect(readFileSync(join(to.folderPath, picture))).toEqual(Buffer.from(png, 'base64'));
  }, 15_000);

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

describe('a version snapshot', () => {
  it('saves an untitled project when history is enabled and avoids flushing existing ones', () => {
    const store = new ProjectStore(dataDir());
    expect(existsSync(store.filePath)).toBe(false);
    store.ensureVersionFolder();
    expect(existsSync(store.filePath)).toBe(true);

    const saved = readFileSync(store.filePath, 'utf8');
    store.dispatch({ type: 'project.meta', description: 'Awaiting autosave' }, 'test');
    store.ensureVersionFolder();
    expect(readFileSync(store.filePath, 'utf8')).toBe(saved);
    store.flush();
  });

  it('captures the manifest and all its bytes while preserving the live files', () => {
    const store = robot();
    const partId = store.project.firmware[0].partId;
    const source = 'code/U1/main.ino';
    const tool = 'extensions/remote/remote.py';
    const picture = 'extensions/remote.png';
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5F8AAAAASUVORK5CYII=';
    mkdirSync(join(store.folderPath, 'extensions', 'remote'), { recursive: true });
    writeFileSync(join(store.folderPath, tool), 'print("ready")\r\n');
    writeFileSync(join(store.folderPath, 'README.md'), 'Unlisted notes');
    store.dispatch({ type: 'extension.set', id: 'remote', title: 'Remote', files: ['remote.py'], imageDataUrl: `data:image/png;base64,${png}` }, 'test');
    store.dispatch({ type: 'firmware.write', partId, path: 'main.ino', content: 'void setup() { }\r\n' }, 'test');

    const snapshot = store.versionSnapshot();
    const manifest: Manifest = JSON.parse(Buffer.from(snapshot.get(MANIFEST_NAME)!).toString('utf8'));
    expect([...snapshot.keys()]).toEqual([MANIFEST_NAME, ...manifest.files.map((file) => file.path)]);
    expect(snapshot.has('README.md')).toBe(false);
    expect(snapshot.get(source)).toEqual(Buffer.from('void setup() { }\r\n'));
    expect(snapshot.get(tool)).toEqual(Buffer.from('print("ready")\r\n'));
    expect(snapshot.get(picture)).toEqual(Buffer.from(png, 'base64'));
    expect(snapshot.get(`assets/models/${STEP}`)).toEqual(Buffer.from('ISO-10303-21;'));
    expect(readFileSync(join(store.folderPath, source), 'utf8')).toBe('void setup() {}\n');
    expect(existsSync(join(store.folderPath, picture))).toBe(false);
    store.flush();
  });

  it('refuses incomplete snapshots and carries a legacy asset from its old location', () => {
    const store = robot();
    const asset = `assets/models/${STEP}`;
    rmSync(join(store.folderPath, asset));
    expect(() => store.versionSnapshot()).toThrow(/assets\/models\/.* is missing/);
    mkdirSync(join(store.dataDir, 'assets'));
    writeFileSync(join(store.dataDir, 'assets', STEP), 'kept in the app, before');
    expect(store.versionSnapshot().get(asset)).toEqual(Buffer.from('kept in the app, before'));
    expect(existsSync(join(store.folderPath, asset))).toBe(false);

    store.dispatch({ type: 'extension.set', id: 'remote', title: 'Remote', files: ['remote.py'] }, 'test');
    expect(() => store.versionSnapshot()).toThrow(/extensions\/remote\/remote\.py.* is missing/);
    store.flush();
  });

  it('refuses a linked extension directory even when its declared file exists', ({ skip }) => {
    const store = robot();
    const outside = dataDir();
    writeFileSync(join(outside, 'remote.py'), 'outside this project');
    mkdirSync(join(store.folderPath, 'extensions'));
    try {
      symlinkSync(outside, join(store.folderPath, 'extensions', 'remote'), process.platform === 'win32' ? 'junction' : 'dir');
    } catch (error) {
      if (process.platform === 'win32' && (error as NodeJS.ErrnoException).code === 'EPERM') return skip('The filesystem does not allow directory junctions.');
      throw error;
    }
    store.dispatch({ type: 'extension.set', id: 'remote', title: 'Remote', files: ['remote.py'] }, 'test');
    expect(() => store.versionSnapshot()).toThrow(/symbolic link/);
    store.flush();
  });

  it.each(['code/U1/.Git/config', 'code/U1/GIT~1/config', '.RobotStudio/versions.git/config', 'code/U1/COM1.h'])('refuses the protected path %s', (path) => {
    const pkg = packProject({ project: createProject(), library: [], generator: 'Robot Studio' });
    pkg.manifest.files.push({ path, holds: 'code', kind: 'code', title: path });
    expect(() => capturePackageSnapshot(pkg, '', '')).toThrow(/reserved package path/);
  });

  it('refuses directory aliases that would collide on Windows', () => {
    const pkg = packProject({ project: createProject(), library: [], generator: 'Robot Studio' });
    for (const path of ['code/U1/Lib/wire.h', 'code/U1/lib/gait.h']) {
      pkg.manifest.files.push({ path, holds: 'code', kind: 'code', title: path });
      pkg.texts[path] = '';
    }
    expect(() => capturePackageSnapshot(pkg, '', '')).toThrow(/Conflicting package paths/);
  });
});
