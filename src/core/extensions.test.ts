import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { applyCommand, type Command } from './commands';
import { actionCommand, describeAction, extensionTarget, launcherOf } from './extensions';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, makeLookup, normalizeProject } from './project';
import type { Project } from './types';

const library = makeLookup(createProject(), (id) => BUILTIN_CATALOG.find((m) => m.id === id));
/** A 1 × 1 PNG: the smallest picture there is. */
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

function robot() {
  let project: Project = createProject('Tool bot');
  const run = (cmd: Command) => {
    const out = applyCommand(project, cmd, library);
    project = out.project;
    return out.result;
  };
  const pi = String(run({ type: 'part.add', moduleId: 'controller.raspberry-pi-zero-2w', name: 'Vision' }).id);
  run({ type: 'firmware.write', partId: pi, path: 'main.py', content: 'print("hi")\n' });
  run({ type: 'firmware.write', partId: pi, path: 'notes.txt', content: 'x' });
  return { run, pi, get project() { return project; } };
}

const remote: Extract<Command, { type: 'extension.set' }> = { type: 'extension.set', id: 'remote', title: 'Remote control', description: 'Drives the robot over Wi-Fi.', icon: 'gamepad', color: '#3B82F6', files: ['remote.py', 'web/index.html', 'flash.bat'] };

describe('extensions: apps and tools made for one robot', () => {
  it('is made with its files and buttons, changed field by field, and taken away', () => {
    const r = robot();
    const made = r.run({ ...remote, partId: 'Vision', actions: [{ label: 'Open the remote', kind: 'run', file: 'remote.py', args: ['--host', '192.168.4.1'] }, { id: 'page', label: 'Open the page', kind: 'open', file: 'web/index.html' }, { label: 'Run vision here', kind: 'code', partId: 'Vision', path: 'main.py' }] });
    expect(made).toMatchObject({ id: 'remote', folder: 'extensions/remote', for: `${r.pi} · Vision`, files: 3 });
    const e = r.project.extensions![0];
    expect(e).toMatchObject({ id: 'remote', title: 'Remote control', icon: 'gamepad', color: '#3b82f6', partId: r.pi });
    // A button without an id is named after its label; a controller given by name is kept by id.
    expect(e.actions.map((a) => a.id)).toEqual(['open-the-remote', 'page', 'run-vision-here']);
    expect(e.actions[2]).toMatchObject({ kind: 'code', partId: r.pi, path: 'main.py' });
    expect(e.actions.map(actionCommand)).toEqual(['python remote.py --host 192.168.4.1', 'open web/index.html', 'python main.py']);
    expect(describeAction(r.project, e.actions[0])).toMatch(/Starts remote\.py on this computer with Python/);
    expect(extensionTarget(r.project, e)).toBe(`${r.pi} · Vision`);

    // One field changed: the rest stays, null clears.
    r.run({ type: 'extension.set', id: 'remote', title: 'Remote', description: null, partId: null });
    expect(r.project.extensions![0]).toMatchObject({ title: 'Remote', icon: 'gamepad', files: remote.files });
    expect(r.project.extensions![0].description).toBeUndefined();
    expect(r.project.extensions![0].partId).toBeUndefined();
    expect(r.project.extensions![0].actions).toHaveLength(3);

    expect(r.run({ type: 'extension.remove', id: 'Remote' })).toMatchObject({ removed: 'remote', files: 3 });
    // A project without extensions says nothing about them.
    expect('extensions' in r.project).toBe(false);
  });

  it('refuses what cannot work, and says why', () => {
    const r = robot();
    const set = (extra: object) => () => r.run({ ...remote, ...extra } as Command);
    expect(set({ id: 'Remote Control' })).toThrow(/lowercase/);
    expect(() => r.run({ type: 'extension.set', id: 'x1' })).toThrow(/needs a title/);
    expect(set({ files: ['../outside.py'] })).toThrow(/not a path inside/);
    expect(set({ files: ['C:/Windows/x.exe'] })).toThrow(/not a path inside/);
    expect(set({ files: ['a.py', 'A.py'] })).toThrow(/named twice/);
    expect(set({ actions: [{ label: 'Go', kind: 'run', file: 'missing.py' }] })).toThrow(/not a file of Remote control/);
    expect(set({ actions: [{ label: 'Go', kind: 'run', file: 'web/index.html' }] })).toThrow(/cannot be started.*open/);
    expect(set({ actions: [{ label: 'Go', kind: 'run', file: 'remote.py', args: ['a\nb'] }] })).toThrow(/args/);
    expect(set({ actions: [{ label: 'Go', kind: 'code', partId: r.pi, path: 'notes.txt' }] })).toThrow(/Python file/);
    expect(set({ actions: [{ label: 'Go', kind: 'code', partId: 'nobody', path: 'main.py' }] })).toThrow(/not a controller/);
    expect(set({ actions: [{ label: 'Go', kind: 'run', file: 'remote.py' }, { label: 'go', kind: 'open', file: 'web/index.html' }] })).toThrow(/its own id/);
    // "Open" is for a page or a document: the computer would start a program handed to it that way.
    expect(set({ actions: [{ label: 'Go', kind: 'open', file: 'flash.bat' }] })).toThrow(/not a page or a document/);
    expect(set({ actions: [{ label: 'Go', kind: 'open', file: 'remote.py' }] })).toThrow(/not a page or a document/);
    expect(set({ icon: 'unicorn' })).toThrow(/icon is one of/);
    expect(set({ imageDataUrl: 'data:image/svg+xml;base64,AAAA' })).toThrow(/PNG, JPEG or WebP/);
    expect(set({ partId: 'ZZ9' })).toThrow(/does not exist/);
    // A button outlives a change of the files only while its file is still among them.
    r.run({ ...remote, actions: [{ label: 'Flash', kind: 'run', file: 'flash.bat' }] });
    expect(() => r.run({ type: 'extension.set', id: 'remote', files: ['remote.py'] })).toThrow(/"flash\.bat", which is not a file/);
    expect(() => r.run({ type: 'extension.remove', id: 'nothing' })).toThrow(/does not exist/);
  });

  it('forgets a board or a control that is gone, and a button whose code is gone — never the extension', () => {
    const r = robot();
    r.run({ type: 'control.set', label: 'stop', action: { kind: 'stop' } });
    r.run({ ...remote, partId: r.pi, controlId: 'IN1', actions: [{ label: 'Run', kind: 'run', file: 'remote.py' }, { label: 'Vision', kind: 'code', partId: r.pi, path: 'main.py' }] });
    r.run({ type: 'firmware.remove', partId: r.pi, path: 'main.py' });
    expect(r.project.extensions![0].actions.map((a) => a.id)).toEqual(['run']);
    r.run({ type: 'control.remove', control: 'IN1' });
    r.run({ type: 'part.remove', ids: [r.pi] });
    expect(r.project.extensions![0]).toMatchObject({ id: 'remote', files: remote.files });
    expect(r.project.extensions![0].partId).toBeUndefined();
    expect(r.project.extensions![0].controlId).toBeUndefined();
  });

  it('knows what starts each kind of file', () => {
    expect(['a.py', 'b.MJS', 'c.exe', 'd.cmd', 'e.ps1', 'f.sh', 'g.html', 'noext'].map(launcherOf)).toEqual(['python', 'node', 'program', 'batch', 'powershell', 'shell', null, null]);
  });

  it('is kept in the package: what it is in extensions.json, its picture beside its folder, each file named as it is on disk', () => {
    const r = robot();
    r.run({ ...remote, imageDataUrl: PNG, actions: [{ label: 'Run', kind: 'run', file: 'remote.py' }] });
    const pkg = packProject({ project: r.project, library: [], generator: 'test' });
    const entries = pkg.manifest.files.filter((f) => f.path.startsWith('extensions/'));
    expect(entries.map((f) => [f.path, f.holds])).toEqual([
      ['extensions/extensions.json', 'project'],
      ['extensions/remote.png', 'image'],
      ['extensions/remote/remote.py', 'file'],
      ['extensions/remote/web/index.html', 'file'],
      ['extensions/remote/flash.bat', 'file'],
    ]);
    // The picture is a file, not text inside the JSON; the files of the extension are on disk, not in the package's texts.
    expect(pkg.texts['extensions/extensions.json']).toContain('"image": "extensions/remote.png"');
    expect(pkg.texts['extensions/extensions.json']).not.toContain('base64');
    expect(pkg.binaries['extensions/remote.png']).toBeInstanceOf(Uint8Array);
    expect('extensions/remote/remote.py' in pkg.texts).toBe(false);

    const back = unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path], (path) => pkg.binaries[path]);
    expect(normalizeProject(back.project).extensions).toEqual(r.project.extensions);
  });

  it('reads a hand-edited project without what makes no sense in it', () => {
    const p = normalizeProject({
      format: 'robot-studio/1',
      extensions: [
        {
          id: 'ok',
          title: 'Fine',
          files: ['a.py', '../../etc/passwd', 'a.py'],
          actions: [
            { id: 'run', label: 'Run', kind: 'run', file: 'a.py' },
            { id: 'bad', label: 'Bad', kind: 'run', file: 'gone.py' },
            { id: 'lines', label: 'Two lines', kind: 'run', file: 'a.py', args: ['a\nb'] },
            { id: 'start', label: 'Opens a program', kind: 'open', file: 'a.py' },
            { id: 'code', label: 'Code', kind: 'code', partId: 'U9', path: 'main.py' },
          ],
          icon: 'unicorn',
          imageDataUrl: 'nonsense',
        },
        { id: 'Bad Id', title: 'x', files: [], actions: [] },
        { id: 'ok', title: 'Twice', files: [], actions: [] },
      ],
    });
    // What the command would refuse is not taken from a file either; the code button named a controller that is not there.
    expect(p.extensions).toEqual([{ id: 'ok', title: 'Fine', files: ['a.py'], actions: [{ id: 'run', label: 'Run', kind: 'run', file: 'a.py' }] }]);
  });
});
