import { describe, expect, it } from 'vitest';
import { PASSIVES } from './catalog/passives';
import { createProject } from './project';
import { BUILTIN_CATALOG } from './catalog';
import { SCH, WIDE_BOX, arrangeSchematic, nextSchematicSlot, symbolLayout, wideBox } from './schematic';
import type { ModuleDef, PartInstance, PinDef } from './types';

describe('compact schematic arrangement', () => {
  it('keeps full-module anchors fixed when unused pins are hidden', () => {
    const def: ModuleDef = { ...PASSIVES[0], id: 'test.six-pins', schematicSymbol: undefined,
      pins: Array.from({ length: 6 }, (_, i) => ({ id: `GPIO${i}`, name: `GPIO ${i}`, kind: 'io', side: 'left' })),
    };
    const full = symbolLayout(def);
    const filtered = symbolLayout(def, new Set(['GPIO5']));
    expect(filtered.pins).toHaveLength(1);
    expect(filtered.byId.GPIO5).toEqual(full.byId.GPIO5);
    expect([filtered.width, filtered.height]).toEqual([full.width, full.height]);
    expect(filtered.bounds).toEqual(full.bounds);
    expect(filtered.primitives).toBe(full.primitives);
    expect(full.pins).toHaveLength(6);
  });

  it('keeps vertical polar terminals and shared strokes aligned independent of pin array order', () => {
    const def = PASSIVES.find((def) => def.specs.capacitor_type === 'tantalum')!;
    const layout = symbolLayout({ ...def, pins: [...def.pins!].reverse() }, new Set(['2']));
    expect(layout.pins.map(({ pin, x, y, side }) => ({ id: pin.id, x, y, side }))).toEqual([
      { id: '1', x: 40, y: 0, side: 'top' }, { id: '2', x: 40, y: 60, side: 'bottom' },
    ]);
    expect(layout.byId['1'].pin.name).toBe('+');
    expect(layout.byId['2'].pin.name).toBe('−');
    expect(layout.bounds.x1).toBeGreaterThanOrEqual(layout.width + 110);
  });

  it('reserves reference and full role-label clearance when Tidy packs modules', () => {
    const def: ModuleDef = { ...PASSIVES[0], id: 'test.named-module', category: 'controller', schematicSymbol: undefined };
    const lookup = () => def;
    const project = { ...createProject('Label clearance'), parts: ['U1', 'U2'].map((id): PartInstance => ({ id, moduleId: def.id, name: 'Long module role and address 0x41', position: [0, 0, 0], rotation: [0, 0, 0], schematic: { x: 420, y: 40 } })) };
    const before = JSON.stringify(project);
    const arranged = arrangeSchematic(project, lookup);
    const layout = symbolLayout(def);
    expect(arranged.U1.y + layout.bounds.y1 + 20).toBeLessThanOrEqual(arranged.U2.y + layout.bounds.y0);
    expect(JSON.stringify(project)).toBe(before);
  });

  it('removes empty controller columns from a power/capacitor/connector sheet without changing manual positions', () => {
    const power: ModuleDef = { ...PASSIVES[0], id: 'test.power', name: 'Power supply', category: 'power', schematicSymbol: undefined };
    const capacitor = PASSIVES.find((def) => def.schematicSymbol?.kind === 'capacitor-polarized')!;
    const connector = PASSIVES.find((def) => def.category === 'connector')!;
    const modules = [power, capacitor, connector];
    const lookup = (id: string) => modules.find((def) => def.id === id);
    const part = (id: string, def: ModuleDef, x: number): PartInstance => ({ id, moduleId: def.id, name: def.name, position: [0, 0, 0], rotation: [0, 0, 0], schematic: { x, y: 40 } });
    const project = { ...createProject('Power distribution'), parts: [part('C2', capacitor, 1140), part('PS1', power, 80), part('J2', connector, 420)] };
    const before = structuredClone(project);
    const arranged = arrangeSchematic(project, lookup);
    expect([arranged.PS1.x, arranged.J2.x, arranged.C2.x]).toEqual([80, 80, 420]);
    const x0 = Math.min(...project.parts.map((item) => arranged[item.id].x));
    const x1 = Math.max(...project.parts.map((item) => arranged[item.id].x + symbolLayout(lookup(item.moduleId)!).width));
    expect(x1 - x0).toBeLessThan(500);
    expect(arranged.PS1.y).not.toBe(arranged.J2.y);
    expect(project).toEqual(before);
    expect(arrangeSchematic(project, lookup)).toEqual(arranged);
    expect(nextSchematicSlot(createProject(), lookup, capacitor).x).toBe(800);
  });
});

describe('narrow module boxes (2026-11-15)', () => {
  const box = (pins: PinDef[]): ModuleDef => ({ ...PASSIVES[0], id: 'test.box', schematicSymbol: undefined, pins });

  it('counts a pin with no side once, on the side it is drawn on', () => {
    const long = 'EN (leave open for enabled)';
    const layout = symbolLayout(box([{ id: 'EN', name: long, kind: 'input' }, { id: 'OUT', name: 'OUT', kind: 'power_out' }]));
    expect(layout.width).toBe(Math.ceil(((long.length + 3) * SCH.charWidth + 44) / SCH.grid) * SCH.grid);
  });

  it('names the pins that make a box too wide', () => {
    expect(wideBox(box([{ id: 'EN', name: 'EN', kind: 'input' }, { id: 'GND', name: 'GND', kind: 'ground' }]))).toBeNull();
    const wide = wideBox(box([{ id: 'V+', name: 'V+ (optional distribution; unused)', kind: 'passive', side: 'left' }, { id: 'OE', name: 'OE (HIGH disables)', kind: 'input', side: 'right' }, { id: 'GND', name: 'GND', kind: 'ground' }]));
    expect(wide!.width).toBeGreaterThan(WIDE_BOX);
    expect(wide!.pins.slice(0, 2)).toEqual(['V+ (optional distribution; unused)', 'OE (HIGH disables)']);
  });

  it('keeps every box of the catalogue within the limit, with a picture too', () => {
    for (const def of BUILTIN_CATALOG.filter((def) => def.pins?.length)) {
      expect([def.id, wideBox(def)]).toEqual([def.id, null]);
      expect([def.id, symbolLayout(def, undefined, true).width <= WIDE_BOX]).toEqual([def.id, true]);
    }
  });
});
