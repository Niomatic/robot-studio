import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { pcbConfiguration, pcbPhysicalConfiguration } from './pcbConfiguration';
import { pcbGraphicIssues } from './pcbGraphics';
import { copperDepths, explicitPcbStackup, mergePcbStackup } from './pcbStack';
import { createProject, normalizeProject } from './project';
import { packProject, unpackProject } from './package';
import type { ModuleDef, Project } from './types';

const module: ModuleDef = { id: 'test.conn', name: 'Test header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }] };
const lookup = () => module;
function fixture(): Project {
  const project = createProject('Stack');
  project.parts = ['J1', 'J2'].map((id) => ({ id, moduleId: module.id, name: id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'N1', name: 'SIGNAL', nodes: project.parts.map((part) => ({ partId: part.id, pinId: '1' })) }];
  project.pcb.placements = { J1: { x: 10, y: 10, rotation: 0, side: 'top' }, J2: { x: 30, y: 10, rotation: 0, side: 'top' } };
  return project;
}
const configure = (project: Project, stackup: Record<string, unknown>) => applyCommand(project, { type: 'pcb.configure', configuration: { stackup } } as never, lookup).project;

describe('the board stack (brief 156)', () => {
  it('works a board without a stack of its own out from its four old fields, and keeps its identity', () => {
    const project = fixture(), { stackup } = pcbConfiguration(project.pcb);
    expect(stackup.stack.copper.map((layer) => layer.layer)).toEqual(['top', 'bottom']);
    expect(stackup.stack.dielectrics).toEqual([{ thickness: 1.6 - 2 * .035, kind: 'core', material: 'FR4', epsilon: 4.5, lossTangent: .02 }]);
    expect(stackup.stack.masks).toEqual({ top: { color: 'green', thickness: .01 }, bottom: { color: 'green', thickness: .01 } });
    expect(stackup.stack.silkscreen).toEqual({ top: 'white', bottom: 'white' });
    expect(Object.keys(pcbPhysicalConfiguration(project.pcb).stackup)).toEqual(['copperLayers', 'thickness', 'copperThickness', 'solderMaskColor']);
  });

  it('builds eight and ten layers, each named, at its depth, and kept through the package', () => {
    const eight = configure(fixture(), { copperLayers: 8 }), stack = pcbConfiguration(eight.pcb).stackup.stack;
    expect(stack.copper.map((layer) => layer.layer)).toEqual(['top', 'inner1', 'inner2', 'inner3', 'inner4', 'inner5', 'inner6', 'bottom']);
    expect(stack.dielectrics.map((item) => item.kind)).toEqual(['prepreg', 'core', 'prepreg', 'core', 'prepreg', 'core', 'prepreg']);
    expect(copperDepths(stack).at(-1)!.bottom).toBeCloseTo(1.6, 6);
    const ten = configure(eight, { copperLayers: 10, copper: Array.from({ length: 10 }, (_, i) => ({ thickness: i === 0 || i === 9 ? .035 : .0175, use: i === 2 ? 'plane' : 'signal', ...(i === 4 ? { color: '#33aa77' } : {}) })), dielectrics: Array.from({ length: 9 }, (_, i) => ({ thickness: .2, kind: i % 2 ? 'core' : 'prepreg', material: 'FR4' })) });
    const config = pcbConfiguration(ten.pcb);
    expect(config.copperLayers).toHaveLength(10);
    expect(config.stackup.thickness).toBeCloseTo(.035 * 2 + .0175 * 8 + .2 * 9, 6);
    expect(config.stackup.stack.copper[2].use).toBe('plane');
    expect(config.stackup.stack.copper[4].color).toBe('#33aa77');
    const pkg = packProject({ project: ten, library: [module], generator: 'stack-test' });
    expect(normalizeProject(unpackProject(pkg.manifest, (path) => pkg.texts[path]).project).pcb.stackup).toEqual(ten.pcb.stackup);
  });

  it('makes a single-sided board on either side, with no vias, and gives it two sides again', () => {
    const single = configure(fixture(), { copperLayers: 1, side: 'bottom' }), config = pcbConfiguration(single.pcb);
    expect(config.copperLayers).toEqual(['bottom']);
    expect(config.stackup.stack.masks.top).toBeNull();
    expect(config.stackup.stack.masks.bottom).toEqual({ color: 'green', thickness: .01 });
    expect(config.stackup.stack.silkscreen).toEqual({ top: 'white', bottom: null });
    expect(config.stackup.stack.dielectrics).toHaveLength(1);
    expect(config.stackup.thickness).toBeCloseTo(1.6, 6);
    expect(() => applyCommand(single, { type: 'pcb.via.add', net: 'N1', at: [20, 20] }, lookup)).toThrow(/single-sided board has no vias/);
    const two = pcbConfiguration(configure(single, { copperLayers: 2 }).pcb).stackup.stack;
    expect(two.masks).toEqual({ top: { color: 'green', thickness: .01 }, bottom: { color: 'green', thickness: .01 } });
    expect(two.silkscreen.bottom).toBe('white');
  });

  it('gives each side its own mask and ink, and the old mask colour recolours both', () => {
    const own = configure(fixture(), { masks: { top: { color: 'black' }, bottom: { color: 'red', thickness: .02 } }, silkscreen: { top: 'yellow', bottom: null } });
    expect(pcbConfiguration(own.pcb).stackup.stack.masks).toEqual({ top: { color: 'black', thickness: .01 }, bottom: { color: 'red', thickness: .02 } });
    expect(pcbConfiguration(own.pcb).stackup.stack.silkscreen).toEqual({ top: 'yellow', bottom: null });
    const blue = pcbConfiguration(configure(own, { solderMaskColor: 'blue' }).pcb).stackup.stack;
    expect([blue.masks.top!.color, blue.masks.bottom!.color]).toEqual(['blue', 'blue']);
  });

  it('refuses a stack that does not add up', () => {
    const project = fixture();
    expect(() => configure(project, { copperLayers: 3 })).toThrow();
    expect(() => configure(project, { copperLayers: 4, copper: [{ thickness: .035 }, { thickness: .035 }] })).toThrow(/one entry for each/);
    expect(() => configure(project, { copper: [{ thickness: .035, color: 'green' }, { thickness: .035 }] })).toThrow(/#rrggbb/);
    expect(() => configure(project, { dielectrics: [{ thickness: .5 }, { thickness: .5 }] })).toThrow(/one entry for each/);
    expect(() => configure(project, { side: 'bottom' })).toThrow(/Only a single-sided board/);
    expect(() => configure(project, { masks: { top: { color: 'pink' }, bottom: null } })).toThrow(/mask colou?r/i);
    expect(() => configure(project, { silkscreen: { top: 'white' } })).toThrow(/top and the bottom/);
  });

  it('will not take away a copper layer that holds copper', () => {
    const six = configure(fixture(), { copperLayers: 6 });
    six.pcb.traces.push({ id: 'T1', netId: 'N1', layer: 'inner3', width: .25, points: [[10, 10], [30, 10]] } as never);
    expect(() => configure(six, { copperLayers: 4 })).toThrow();
  });

  it('writes the stack out whole for an editor, and merges a patch over it', () => {
    const resolved = pcbConfiguration(configure(fixture(), { copperLayers: 4 }).pcb).stackup;
    const explicit = explicitPcbStackup(resolved);
    expect(explicit.copper).toHaveLength(4);
    expect(explicit.dielectrics).toHaveLength(3);
    const merged = mergePcbStackup(explicit, { copperLayers: 2 });
    expect(merged.copper).toBeUndefined();
    expect(merged.dielectrics).toBeUndefined();
    expect(mergePcbStackup(explicit, { copper: explicit.copper.map((layer) => ({ ...layer, thickness: .07 })) }).thickness).toBeCloseTo(resolved.thickness + 4 * .035, 6);
  });

  it('says when something is drawn on a side the stack makes no silkscreen or mask for', () => {
    const single = configure(fixture(), { copperLayers: 1 });
    single.pcb.graphics = [{ id: 'G1', layer: 'bottom-silk', kind: 'text', text: 'X', at: [20, 20], height: 1, rotation: 0, width: .15 }, { id: 'G2', layer: 'top-silk', kind: 'text', text: 'Y', at: [20, 25], height: 1, rotation: 0, width: .15 }] as never;
    expect(pcbGraphicIssues(single.pcb, 'PCB1', 'Board').map((issue) => issue.code)).toEqual(['pcb.graphic_unmade']);
  });
});
