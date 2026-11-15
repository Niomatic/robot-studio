import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '../catalog';
import { applyCommand, type Command } from '../commands';
import { createProject } from '../project';

const lookup = (id: string) => BUILTIN_CATALOG.find((m) => m.id === id);

function withController() {
  const added = applyCommand(createProject(), { type: 'part.add', moduleId: 'controller.arduino-nano' }, lookup);
  const partId = String(added.result.id);
  const project = applyCommand(added.project, { type: 'firmware.write', partId, path: 'main.ino', content: 'void setup() {}\n' }, lookup).project;
  return { project, partId };
}

describe('firmware.writeMany', () => {
  it('writes several files of one controller in one step', () => {
    const { project, partId } = withController();
    const out = applyCommand(project, { type: 'firmware.writeMany', partId, files: [{ path: 'main.ino', content: 'void setup() { go(); }\n' }, { path: 'lib/go.h', content: 'void go() {}\n' }] }, lookup);
    expect(out.result).toEqual({ partId, paths: ['main.ino', 'lib/go.h'], created: ['lib/go.h'] });
    expect(out.project.firmware.filter((f) => f.partId === partId).map((f) => [f.path, f.content])).toEqual([['main.ino', 'void setup() { go(); }\n'], ['lib/go.h', 'void go() {}\n']]);
  });

  it('writes nothing when one file is wrong: the pin map, a bad path, a repeat, no files', () => {
    const { project, partId } = withController();
    const before = structuredClone(project);
    const bad: Command[] = [
      { type: 'firmware.writeMany', partId, files: [{ path: 'main.ino', content: 'x' }, { path: 'pins.h', content: '#define X 1\n' }] },
      { type: 'firmware.writeMany', partId, files: [{ path: 'main.ino', content: 'x' }, { path: '../escape.h', content: '' }] },
      { type: 'firmware.writeMany', partId, files: [{ path: 'main.ino', content: 'x' }, { path: 'main.ino', content: 'y' }] },
      { type: 'firmware.writeMany', partId, files: [{ path: 'main.ino', content: 42 as unknown as string }] },
      { type: 'firmware.writeMany', partId, files: [] },
    ];
    for (const cmd of bad) {
      expect(() => applyCommand(project, cmd, lookup)).toThrow();
      expect(project).toEqual(before);
    }
    expect(() => applyCommand(project, bad[0], lookup)).toThrow(/generated from the schematic/);
    expect(() => applyCommand(project, bad[2], lookup)).toThrow(/listed twice/);
  });
});
