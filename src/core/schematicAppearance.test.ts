import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { applyCommand, type Command } from './commands';
import { boardById } from './boards';
import { createProject, normalizeProject } from './project';
import { defaultSchematicIcon, normalizeSchematicAppearance, partKind, resolvedSchematicAppearance, validateSchematicAppearance } from './schematicAppearance';
import type { ModuleDef } from './types';

const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);
const partTarget = (id: string) => ({ kind: 'part' as const, id });

function fixture() {
  let project = createProject();
  const run = (command: Command) => { const outcome = applyCommand(project, command, lookup); project = outcome.project; return outcome.result; };
  const partId = String(run({ type: 'part.add', moduleId: 'motor.servo.ds3218', boardId: 'PCB1' }).id);
  return { get project() { return project; }, partId, run };
}

describe('schematic avatar defaults and overrides', () => {
  it.each([
    ['motor.servo.ds3218', 'servo'], ['motor.stepper.nema17-40', 'stepper'],
    ['motor.dc.n20-6v-100rpm', 'dc-motor'], ['motor.bldc.2212-920kv', 'bldc'],
    ['controller.esp32-devkit-v1', 'board'], ['passive.resistor.mrs25-1000', 'component'],
  ])('recognises %s from metadata even with an unrelated ID', (id, icon) => {
    const original = lookup(id);
    expect(original).toBeDefined();
    const def: ModuleDef = { ...structuredClone(original!), id: 'custom.opaque', name: 'Imported hardware', tags: [] };
    expect(defaultSchematicIcon(def)).toBe(icon);
  });

  it.each([
    ['sensor.camera.rpi-camera-3', 'camera'], ['sensor.imu.mpu6050', 'sensor'], ['power.regulator.ubec-6v-10a', 'power'],
    ['comms.antenna.taoglas-fxp73-ufl', 'radio'], ['comms.bluetooth.hc-05', 'radio'], ['display.oled.ssd1306-096', 'display'],
  ])('tells %s apart as the kind of hardware it is (brief 193)', (id, icon) => {
    expect(defaultSchematicIcon(lookup(id))).toBe(icon);
  });

  it('gives a part its own kind, else the kind of its group, else of its module — and none to a part that is no hardware (brief 193)', () => {
    const t = fixture();
    const servo = t.project.parts.find((part) => part.id === t.partId)!;
    expect(partKind(t.project, lookup, servo)).toBe('servo');
    t.run({ type: 'schematic.appearance.set', target: { kind: 'group', id: 'actuators' }, appearance: { icon: 'motor' } });
    expect(partKind(t.project, lookup, t.project.parts.find((part) => part.id === t.partId)!)).toBe('motor');
    t.run({ type: 'schematic.appearance.set', target: partTarget(t.partId), appearance: { icon: 'bldc' } });
    expect(partKind(t.project, lookup, t.project.parts.find((part) => part.id === t.partId)!)).toBe('bldc');
    expect(resolvedSchematicAppearance(t.project, lookup, partTarget(t.partId)).icon).toBe('bldc');
    const plate = BUILTIN_CATALOG.find((def) => !def.pins?.length && def.category === 'structure')!;
    expect(partKind(t.project, lookup, { id: 'X1', name: 'x', moduleId: plate.id, position: [0, 0, 0], rotation: [0, 0, 0] })).toBeNull();
  });

  it('recognises battery and sensor metadata and keeps an unknown actuator generic', () => {
    expect(defaultSchematicIcon(BUILTIN_CATALOG.find((def) => def.specs.capacity_mAh))).toBe('battery');
    expect(defaultSchematicIcon(BUILTIN_CATALOG.find((def) => def.category === 'sensor'))).toBe('sensor');
    expect(defaultSchematicIcon({ ...lookup('motor.servo.ds3218')!, specs: {}, pins: [{ id: 'X', name: 'X', kind: 'passive' }] })).toBe('motor');
  });

  it('uses the real homogeneous actuator type for the group, with generic mixed/empty fallback and explicit group settings last', () => {
    const target = { kind: 'group' as const, id: 'actuators' };
    expect(resolvedSchematicAppearance(createProject(), lookup, target)).toEqual({ icon: 'motor' });
    const t = fixture();
    t.run({ type: 'part.add', moduleId: 'motor.servo.sg90' });
    t.run({ type: 'schematic.appearance.set', target: partTarget(t.partId), appearance: { icon: 'bldc', color: '#123456' } });
    expect(resolvedSchematicAppearance(t.project, lookup, target)).toEqual({ icon: 'servo' });
    t.run({ type: 'schematic.appearance.set', target, appearance: { icon: 'stepper', color: '#345678' } });
    expect(resolvedSchematicAppearance(t.project, lookup, target)).toEqual({ icon: 'stepper', color: '#345678' });
    t.run({ type: 'schematic.appearance.set', target, appearance: null });
    t.run({ type: 'part.add', moduleId: 'motor.stepper.nema17-40' });
    const before = structuredClone(t.project);
    expect(resolvedSchematicAppearance(t.project, lookup, target)).toEqual({ icon: 'motor' });
    expect(t.project).toEqual(before);
  });

  it('shows the single actual battery avatar for its group, while explicit group overrides win without changing part inheritance', () => {
    const t = fixture(), target = { kind: 'group' as const, id: 'batteries' };
    const moduleId = BUILTIN_CATALOG.find((def) => def.category === 'power' && typeof def.specs.capacity_mAh === 'number')!.id;
    const batteryId = String(t.run({ type: 'part.add', moduleId }).id);
    expect(resolvedSchematicAppearance(t.project, lookup, target)).toEqual({ icon: 'battery' });
    const imageDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';
    t.run({ type: 'schematic.appearance.set', target: partTarget(batteryId), appearance: { icon: 'module', color: '#123456', imageDataUrl } });
    expect(resolvedSchematicAppearance(t.project, lookup, target)).toEqual({ icon: 'module', color: '#123456', imageDataUrl });
    t.run({ type: 'schematic.appearance.set', target, appearance: { icon: 'battery', color: '#345678', imageDataUrl: null } });
    const before = structuredClone(t.project);
    expect(resolvedSchematicAppearance(t.project, lookup, target)).toEqual({ icon: 'battery', color: '#345678', imageDataUrl: null });
    expect(resolvedSchematicAppearance(t.project, lookup, partTarget(batteryId))).toEqual({ icon: 'module', color: '#123456', imageDataUrl });
    expect(t.project).toEqual(before);
    t.run({ type: 'schematic.appearance.set', target, appearance: null });
    t.run({ type: 'part.add', moduleId });
    expect(resolvedSchematicAppearance(t.project, lookup, target)).toEqual({ icon: 'battery' });
  });

  it('inherits group settings, applies instance settings last, and resets without touching engineering data', () => {
    const t = fixture();
    const before = structuredClone(t.project);
    t.run({ type: 'schematic.appearance.set', target: { kind: 'group', id: 'actuators' }, appearance: { color: '#AABBCC', icon: 'motor' } });
    expect(resolvedSchematicAppearance(t.project, lookup, partTarget(t.partId))).toEqual({ icon: 'motor', color: '#aabbcc' });
    t.run({ type: 'schematic.appearance.set', target: partTarget(t.partId), appearance: { icon: 'servo' } });
    expect(resolvedSchematicAppearance(t.project, lookup, partTarget(t.partId))).toEqual({ icon: 'servo', color: '#aabbcc' });
    t.run({ type: 'schematic.appearance.set', target: partTarget(t.partId), appearance: null });
    expect(resolvedSchematicAppearance(t.project, lookup, partTarget(t.partId))).toEqual({ icon: 'motor', color: '#aabbcc' });
    t.run({ type: 'schematic.appearance.set', target: { kind: 'group', id: 'actuators' }, appearance: null });
    expect(resolvedSchematicAppearance(t.project, lookup, partTarget(t.partId))).toEqual({ icon: 'servo' });
    // The avatar was edited and reset: only the date of that edit is new.
    const undated = (parts: typeof before.parts) => parts.map(({ schematicEditedAt: _edited, ...part }) => part);
    expect(undated(t.project.parts)).toEqual(undated(before.parts));
    expect(t.project.parts.find((part) => part.id === t.partId)!.schematicEditedAt! >= before.parts.find((part) => part.id === t.partId)!.schematicEditedAt!).toBe(true);
    expect(t.project.pcb).toEqual(before.pcb);
    expect(t.project.nets).toEqual(before.nets);
    expect(t.project.mates).toEqual(before.mates);
    expect(t.project.customModules).toEqual(before.customModules);
  });

  it('persists board, group and part settings across save/reopen, including the implicit first board', () => {
    const t = fixture();
    t.run({ type: 'schematic.appearance.set', target: { kind: 'group', id: 'boards' }, appearance: { color: '#3579ab' } });
    t.run({ type: 'schematic.appearance.set', target: { kind: 'board', id: 'PCB1' }, appearance: { icon: 'sensor' } });
    t.run({ type: 'schematic.appearance.set', target: partTarget(t.partId), appearance: { color: '#993344' } });
    const reopened = normalizeProject(JSON.parse(JSON.stringify(t.project)));
    expect(boardById(reopened, 'PCB1').appearance).toEqual({ icon: 'sensor' });
    expect(resolvedSchematicAppearance(reopened, lookup, { kind: 'board', id: 'PCB1' })).toEqual({ icon: 'sensor', color: '#3579ab' });
    expect(resolvedSchematicAppearance(reopened, lookup, partTarget(t.partId))).toEqual({ icon: 'servo', color: '#993344' });
    expect(reopened.parts).toEqual(t.project.parts);
    expect(reopened.pcb).toEqual(t.project.pcb);
  });

  it('can suppress an inherited bitmap per part while preserving the group image and normal inheritance on reset', () => {
    const t = fixture();
    const imageDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';
    t.run({ type: 'schematic.appearance.set', target: { kind: 'group', id: 'actuators' }, appearance: { imageDataUrl } });
    t.run({ type: 'schematic.appearance.set', target: partTarget(t.partId), appearance: { icon: 'servo', imageDataUrl: null } });
    const reopened = normalizeProject(JSON.parse(JSON.stringify(t.project)));
    expect(resolvedSchematicAppearance(reopened, lookup, partTarget(t.partId))).toEqual({ icon: 'servo', imageDataUrl: null });
    expect(reopened.parts[0].schematicAppearance).toEqual({ icon: 'servo', imageDataUrl: null });
    expect(reopened.schematicAppearance?.actuators?.imageDataUrl).toBe(imageDataUrl);
    t.run({ type: 'schematic.appearance.set', target: partTarget(t.partId), appearance: null });
    expect(resolvedSchematicAppearance(t.project, lookup, partTarget(t.partId)).imageDataUrl).toBe(imageDataUrl);
  });

  it('rejects missing, mechanical and unknown-group targets atomically', () => {
    const t = fixture();
    const mechanical = String(t.run({ type: 'part.add', moduleId: BUILTIN_CATALOG.find((def) => !def.pins?.length && def.category === 'structure')!.id }).id);
    const before = structuredClone(t.project);
    for (const target of [{ kind: 'part', id: 'missing' }, { kind: 'board', id: 'missing' }, { kind: 'group', id: 'overview' }, partTarget(mechanical)] as const) {
      expect(() => t.run({ type: 'schematic.appearance.set', target, appearance: { color: '#334455' } })).toThrow();
    }
    expect(t.project).toEqual(before);
  });

  it.each([{ icon: 'unknown' }, { color: 'red' }, { color: '#1234' }, { imageDataUrl: 'https://example.test/avatar.png' }, { unexpected: true }, null, []])('fails closed on invalid stored display metadata: %j', (value) => {
    expect(() => validateSchematicAppearance(value)).toThrow();
  });

  it('validates stored appearances without requiring an external library lookup', () => {
    const project = createProject();
    project.parts.push({ id: 'U1', moduleId: 'external.unavailable', name: 'External module', position: [0, 0, 0], rotation: [0, 0, 0], schematicAppearance: { icon: 'module', color: '#AABBCC' } });
    normalizeSchematicAppearance(project);
    expect(project.parts[0].schematicAppearance).toEqual({ icon: 'module', color: '#aabbcc' });
    const invalid = structuredClone(project);
    invalid.schematicAppearance = { overview: { icon: 'board' } } as never;
    expect(() => normalizeSchematicAppearance(invalid)).toThrow(/only boards/);
  });
});
