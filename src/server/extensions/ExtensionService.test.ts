import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ExtensionConfirm, RunState } from '@core/protocol';
import { unzip, zip } from '../package/archive';
import { RunService } from '../python/RunService';
import { ProjectStore } from '../store';
import { ExtensionService } from './ExtensionService';

/**
 * Extensions on disk and running: the files an agent brings land in the project's own
 * `extensions/<id>/` folder and travel with it; a button starts a real program — once the
 * person has said yes.
 */

let dataDir: string;
let work: string;
let store: ProjectStore;
let runs: RunService;
let extensions: ExtensionService;
const opened: string[] = [];

/** Waits for the job to end; returns everything it printed. */
function finished(service: RunService): Promise<string> {
  return new Promise((resolve) => {
    const check = () => {
      if (service.state.running) return;
      service.off('state', check);
      resolve(service.read());
    };
    service.on('state', check);
    check();
  });
}

/** Prints its arguments exactly as it received them, then a line from its input. */
const ECHO = `const lines = require('node:readline').createInterface({ input: process.stdin });
console.log(JSON.stringify(process.argv.slice(2)));
console.log('project=' + require('node:path').basename(process.env.ROBOT_STUDIO_PROJECT));
lines.once('line', (line) => { console.log('got ' + line); process.exit(Number(line)); });
`;

beforeAll(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-ext-'));
  work = join(dataDir, 'agent-work');
  mkdirSync(join(work, 'panel', 'assets'), { recursive: true });
  store = new ProjectStore(dataDir);
  store.newProject('Tool Bot', 'test');
  runs = new RunService(store, dataDir);
  extensions = new ExtensionService(store, runs, dataDir, (path) => opened.push(path));
});

afterAll(() => {
  runs?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const dir = (id: string) => join(store.folderPath, 'extensions', id);

describe('extensions on disk', () => {
  it('takes in text, a file, a folder and a zip — into the project folder, where the manifest lists them', () => {
    writeFileSync(join(work, 'blob.bin'), Buffer.from([0, 1, 2, 255]));
    writeFileSync(join(work, 'panel', 'index.html'), '<h1>Panel</h1>');
    writeFileSync(join(work, 'panel', 'assets', 'app.js'), 'console.log(1)');
    writeFileSync(join(work, 'kit.zip'), zip({ 'kit/README.md': Buffer.from('# Kit'), 'kit/lib/util.js': Buffer.from('module.exports = 1') }));

    const made = extensions.put(
      {
        id: 'bench',
        title: 'Bench tools',
        icon: 'terminal',
        files: [{ path: 'echo.js', text: ECHO }, { path: 'data/blob.bin', from: join(work, 'blob.bin') }],
        folder: join(work, 'panel'),
        archive: join(work, 'kit.zip'),
        actions: [{ id: 'echo', label: 'Echo', kind: 'run', file: 'echo.js', args: ['plain', 'two words', 'a"quote', 'x & y | z', '100%', 'back\\slash\\', '^caret'] }, { id: 'page', label: 'Open the panel', kind: 'open', file: 'index.html' }],
      },
      'test',
    );
    // One top folder of an archive is its content; a folder keeps its paths.
    const files = ['README.md', 'lib/util.js', 'assets/app.js', 'index.html', 'echo.js', 'data/blob.bin'];
    expect(made).toMatchObject({ id: 'bench', folder: dir('bench'), written: 6, files });
    for (const file of files) expect(existsSync(join(dir('bench'), file)), file).toBe(true);
    expect([...readFileSync(join(dir('bench'), 'data/blob.bin'))]).toEqual([0, 1, 2, 255]);

    // The project says what it is; the package names every file; a text file can be read, a binary one not.
    expect(store.project.extensions![0].files).toEqual(files);
    const listed = store.listing().files.filter((f) => f.path.startsWith('extensions/'));
    expect(listed.map((f) => f.path)).toEqual(['extensions/extensions.json', ...files.map((f) => `extensions/bench/${f}`)]);
    expect(listed.find((f) => f.path === 'extensions/bench/data/blob.bin')).toMatchObject({ holds: 'file', bytes: 4 });
    expect(store.fileText('extensions/bench/README.md')).toBe('# Kit');
    expect(store.fileText('extensions/bench/data/blob.bin')).toBeNull();
    expect(extensions.state().items.bench).toEqual({ bytes: expect.any(Number), missing: [], trusted: false });
  });

  it('adds, replaces and removes single files; refuses what would leave the folder, before writing anything', () => {
    extensions.put({ id: 'bench', files: [{ path: 'README.md', text: '# Kit 2' }, { path: 'notes.txt', text: 'n' }], removeFiles: ['lib/util.js'] }, 'test');
    expect(readFileSync(join(dir('bench'), 'README.md'), 'utf8')).toBe('# Kit 2');
    expect(existsSync(join(dir('bench'), 'lib'))).toBe(false);
    expect(store.project.extensions![0].files).toEqual(['README.md', 'assets/app.js', 'index.html', 'echo.js', 'data/blob.bin', 'notes.txt']);

    expect(() => extensions.put({ id: 'bench', files: [{ path: '../../escape.txt', text: 'x' }] }, 'test')).toThrow(/not a path inside/);
    expect(() => extensions.put({ id: 'bench', files: [{ path: 'a.txt', text: 'x', from: 'C:/x' }] }, 'test')).toThrow(/one of the two/);
    expect(() => extensions.put({ id: 'bench', files: [{ path: 'a.txt', from: 'relative.txt' }] }, 'test')).toThrow(/absolute path/);
    expect(() => extensions.put({ id: 'bench', removeFiles: ['echo.js'] }, 'test')).toThrow(/"echo\.js", which is not a file/);
    // The refused change wrote nothing and removed nothing.
    expect(existsSync(join(dir('bench'), 'a.txt'))).toBe(false);
    expect(existsSync(join(dir('bench'), 'echo.js'))).toBe(true);
    expect(existsSync(join(store.folderPath, 'escape.txt'))).toBe(false);
  });

  it('asks before an extension runs for the first time, then starts the program with exactly its arguments', async () => {
    const asked = (await extensions.run('bench', 'echo')) as ExtensionConfirm;
    expect(asked).toMatchObject({ confirm: true, title: 'Bench tools', label: 'Echo', folder: dir('bench') });
    expect(asked.command).toMatch(/^node echo\.js plain/);
    expect(runs.state.running).toBe(false);

    const started = (await extensions.run('bench', 'echo', true)) as RunState;
    expect(started).toMatchObject({ kind: 'tool', running: true, extension: 'bench', action: 'echo', label: 'Bench tools · Echo' });
    await expect(extensions.run('bench', 'echo')).rejects.toThrow(/still running/);
    runs.send('7');
    const out = await finished(runs);
    // Through the shell that hosts it, every argument arrives as it was given.
    expect(JSON.parse(out.split('\n').find((l) => l.startsWith('['))!)).toEqual(['plain', 'two words', 'a"quote', 'x & y | z', '100%', 'back\\slash\\', '^caret']);
    expect(out).toContain(`project=${store.folderPath.split(/[\\/]/).pop()}`);
    expect(out).toContain('got 7');
    expect(runs.state).toMatchObject({ running: false, exitCode: 7 });

    // The yes is remembered for this extension, in this folder, on this computer — also by a service started later.
    expect(extensions.state().items.bench.trusted).toBe(true);
    expect(new ExtensionService(store, runs, dataDir).state().items.bench.trusted).toBe(true);
  }, 30_000);

  it('runs once for an agent the person said yes to, without remembering it', async () => {
    extensions.put({ id: 'once', title: 'Once', files: [{ path: 'hi.js', text: 'console.log("hi")' }], actions: [{ label: 'Hi', kind: 'run', file: 'hi.js' }] }, 'test');
    await extensions.run('once', undefined, 'once');
    expect(await finished(runs)).toContain('hi');
    // The person's own first press still asks.
    expect(await extensions.run('once', undefined)).toMatchObject({ confirm: true, title: 'Once' });
    extensions.remove('once', true, 'test');
  }, 30_000);

  it('stops a running program, opens a file with the computer\'s app, and says when a file is gone', async () => {
    extensions.put({ id: 'bench', files: [{ path: 'wait.js', text: 'console.log("waiting"); setInterval(() => {}, 1000);' }], actions: [{ id: 'wait', label: 'Wait', kind: 'run', file: 'wait.js' }, { id: 'page', label: 'Open the panel', kind: 'open', file: 'index.html' }] }, 'test');
    await extensions.run('bench', 'wait');
    await new Promise<void>((resolve) => {
      const seen = () => runs.read().includes('waiting') && (runs.off('output', seen), resolve());
      runs.on('output', seen);
      seen();
    });
    runs.stop();
    expect(await finished(runs)).toContain('Stopped.');
    expect(runs.state).toMatchObject({ running: false, exitCode: null });

    expect(await extensions.run('bench', 'page')).toEqual({ opened: join(dir('bench'), 'index.html') });
    expect(opened).toEqual([join(dir('bench'), 'index.html')]);
    await expect(new ExtensionService(store, runs, dataDir).run('bench', 'page')).rejects.toThrow(/needs the desktop app/);

    rmSync(join(dir('bench'), 'wait.js'));
    expect(extensions.state().items.bench.missing).toEqual(['wait.js']);
    await expect(extensions.run('bench', 'wait')).rejects.toThrow(/wait\.js is not in/);
  }, 30_000);

  it.runIf(process.platform === 'win32')('runs a batch script, given plain arguments only', async () => {
    extensions.put({ id: 'bat', title: 'Batch', files: [{ path: 'say hello.bat', text: '@echo off\r\necho hello %1 from %~n0\r\nexit /b 3\r\n' }], actions: [{ label: 'Say', kind: 'run', file: 'say hello.bat', args: ['there'] }, { id: 'bad', label: 'Bad', kind: 'run', file: 'say hello.bat', args: ['a & b'] }] }, 'test');
    await extensions.run('bat', 'say', true);
    expect(await finished(runs)).toContain('hello there from say hello');
    expect(runs.state.exitCode).toBe(3);
    await expect(extensions.run('bat', 'bad')).rejects.toThrow(/plain arguments/);
  }, 30_000);

  it('travels with the project: in the exported archive, and back out of it', () => {
    const archive = join(dataDir, 'tool-bot.robotstudio.zip');
    const out = store.exportArchive(archive);
    expect(out.missing).toEqual(['extensions/bench/wait.js']); // deleted from disk above
    const inside = unzip(readFileSync(archive));
    expect(inside['extensions/bench/echo.js'].toString('utf8')).toBe(ECHO);
    expect([...inside['extensions/bench/data/blob.bin']]).toEqual([0, 1, 2, 255]);

    const other = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-studio-ext2-')));
    try {
      other.openFile(archive, 'test');
      expect(other.project.extensions!.map((e) => e.id)).toContain('bench');
      expect(readFileSync(join(other.folderPath, 'extensions', 'bench', 'echo.js'), 'utf8')).toBe(ECHO);
      // Another computer has allowed nothing yet.
      expect(new ExtensionService(other, runs, other.dataDir).state().items.bench.trusted).toBe(false);
    } finally {
      rmSync(other.dataDir, { recursive: true, force: true });
    }
  });

  it('is removed from the project with its files left in place, so Undo brings it back whole — or with them, for good', () => {
    const before = store.project.extensions!.length;
    expect(extensions.remove('Bench tools', false, 'test')).toMatchObject({ removed: 'bench', filesOnDisk: expect.stringMatching(/^kept/) });
    expect(store.project.extensions?.length ?? 0).toBe(before - 1);
    expect(existsSync(join(dir('bench'), 'echo.js'))).toBe(true);
    expect(store.listing().files.some((f) => f.path.startsWith('extensions/bench/'))).toBe(false);
    store.undo('test');
    expect(store.project.extensions!.find((e) => e.id === 'bench')!.files).toContain('echo.js');

    extensions.remove('bench', true, 'test');
    expect(existsSync(dir('bench'))).toBe(false);
  });

  it('asks again for a project that comes back as an archive: the yes was for the folder it was given in', () => {
    // The archive of the earlier test holds "bench", which was allowed to run where it was.
    store.openFile(join(dataDir, 'tool-bot.robotstudio.zip'), 'test');
    expect(store.project.extensions!.map((e) => e.id)).toContain('bench');
    expect(extensions.state().items.bench).toMatchObject({ trusted: false });
  });
});
