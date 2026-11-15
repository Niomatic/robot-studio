import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { createProject } from './project';
import { AVATAR, PICTURE_BAND, schematicTitle, symbolLayout } from './schematic';
import { sheetSymbols } from './schematicDrawing';
import { codeEntry } from './sketch';
import type { ModuleDef, Project } from './types';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';
const BOX: ModuleDef = {
  id: 'test.unit', name: 'Acme ESP32-DevKitC-32UE', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: [{ id: 'A', name: 'A', kind: 'io', side: 'left' }, { id: 'B', name: 'B', kind: 'io', side: 'right' }],
};
const lookup = (id: string) => (id === BOX.id ? BOX : undefined);

function unit() {
  let project: Project = createProject('Units');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  const id = String(run({ type: 'part.add', moduleId: BOX.id, boardId: 'PCB1', name: 'Gait controller' }).id);
  return { get project() { return project; }, run, id };
}

describe('a unit with a picture (brief 121)', () => {
  it('opens with a square avatar and its title beside it, and keeps nothing under the box', () => {
    const plain = symbolLayout(BOX), pictured = symbolLayout(BOX, undefined, true);
    const { picture, title } = pictured;
    expect(picture!.x1 - picture!.x0).toBe(AVATAR);
    expect(picture!.y1 - picture!.y0).toBe(AVATAR);
    expect(title!.x0).toBeGreaterThan(picture!.x1);
    expect(title!.x1).toBeLessThanOrEqual(pictured.width);
    expect(pictured.width).toBeGreaterThanOrEqual(220);
    // Only the band is added to its height; the lines under a plain box are gone.
    expect(pictured.height - plain.height).toBe(PICTURE_BAND);
    expect(pictured.bounds.y1 - pictured.height).toBeLessThan(plain.bounds.y1 - plain.height - PICTURE_BAND);
    expect(pictured.byId.A.y % 20).toBe(0);
  });

  it('is titled by its own title, else by its name, with the exact module under it', () => {
    const t = unit();
    const part = () => t.project.parts.find((p) => p.id === t.id)!;
    expect(schematicTitle(part(), BOX)).toEqual({ title: 'Gait controller', detail: BOX.name });
    t.run({ type: 'schematic.appearance.set', target: { kind: 'part', id: t.id }, appearance: { imageDataUrl: PNG, title: '  ESP32   controller ' } });
    expect(part().schematicAppearance?.title).toBe('ESP32 controller');
    expect(sheetSymbols(t.project, lookup, true, null)[0]).toMatchObject({ picture: PNG, title: 'ESP32 controller', detail: BOX.name });
    expect(schematicTitle({ ...part(), schematicAppearance: { title: BOX.name } }, BOX)).toEqual({ title: BOX.name });
  });

  it('takes a title for a part only, as short plain text', () => {
    const t = unit();
    const set = (target: { kind: 'part' | 'board' | 'group'; id: string }, title: unknown) => t.run({ type: 'schematic.appearance.set', target, appearance: { title } } as Command);
    expect(() => set({ kind: 'part', id: t.id }, '')).toThrow(/1–48/);
    expect(() => set({ kind: 'part', id: t.id }, 'x'.repeat(49))).toThrow(/1–48/);
    expect(() => set({ kind: 'part', id: t.id }, 'line\nbreak')).not.toThrow();
    expect(() => set({ kind: 'board', id: 'PCB1' }, 'Main board')).toThrow(/belongs to a part/);
    expect(() => set({ kind: 'group', id: 'modules' }, 'Modules')).toThrow(/belongs to a part/);
  });
});

describe('a programmed unit links to its code (brief 124)', () => {
  const CONTROLLER: ModuleDef = { ...BOX, id: 'test.controller', programmable: { platform: 'arduino-avr', fqbn: 'arduino:avr:nano', logicVoltage: 5 } } as ModuleDef;

  it('keeps a place for the link above the top right of the box, so the title keeps the header, with or without a picture', () => {
    for (const picture of [false, true]) {
      const layout = symbolLayout(CONTROLLER, undefined, picture);
      expect(layout.code!.x1).toBe(layout.width);
      expect(layout.code!.y1).toBeLessThanOrEqual(0);
      expect(layout.code!.y0).toBeGreaterThanOrEqual(layout.bounds.y0);
      if (picture) expect(layout.title!.x1).toBe(layout.width - 8);
    }
    expect(symbolLayout(BOX).code).toBeUndefined();
  });

  it('opens on the main file, else the first, else the pin map the wiring generates', () => {
    const project = createProject('Code');
    const files = (paths: string[]) => ({ ...project, firmware: paths.map((path) => ({ partId: 'U1', path, content: '' })) });
    expect(codeEntry(files(['lib/gait.h', 'main.ino']), 'U1', CONTROLLER)).toEqual({ path: 'main.ino', files: 2 });
    expect(codeEntry(files(['vision/util.py', 'vision/main.py']), 'U1', CONTROLLER).path).toBe('vision/main.py');
    expect(codeEntry(files(['notes.h']), 'U1', CONTROLLER).path).toBe('notes.h');
    expect(codeEntry(files([]), 'U1', CONTROLLER)).toEqual({ path: 'pins.h', files: 0 });
  });
});
