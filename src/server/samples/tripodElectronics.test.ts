import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '@core/commands';
import { BUILTIN_CATALOG } from '@core/catalog';
import { runChecks } from '@core/checks';
import { createProject, makeLookup, normalizeModule } from '@core/project';
import { routeTies, isRouted } from '@core/routes';
import { TRIPOD, buildTripod, tripodModules } from '@core/samples/tripod';
import { CSI_ADAPTER, LED_CAPACITOR, T2_ANTENNA, T2_BUCK, T2_CAMERA, T2_DRIVER, T2_ESP32, T2_FUSE, T2_IMU, T2_PI, T2_UBEC, t2Channel, t2ElectronicsModules } from '@core/samples/tripod/electronics';
import { LIGHTING, t2LightingModules } from '@core/samples/tripod/lighting';
import { t2HarnessModules } from '@core/samples/tripod/harness';
import { RANGE } from '@core/samples/tripod/rangeSensor';
import type { ModuleLookup, Project } from '@core/types';
import { localKernel } from '../kernel/Kernel';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';

let directory: string;
let project: Project;
let lookup: ModuleLookup;

const prepare = async () => {
  directory = mkdtempSync(join(tmpdir(), 'robot-studio-t2-electronics-'));
  const store = new ProjectStore(directory);
  const solids = new SolidService(store, localKernel, directory);
  project = createProject(TRIPOD.name);
  const run = (command: Command) => {
    const out = applyCommand(project, command, store.libraryLookup);
    project = out.project;
    return out.result;
  };
  for (const input of tripodModules()) run({ type: 'module.define', module: input.solid ? (await solids.prepare(input)).def : input });
  buildTripod(run, () => ({ project, lookup: makeLookup(project, store.libraryLookup) }));
  lookup = makeLookup(project, store.libraryLookup);
};

const byModule = (moduleId: string) => project.parts.filter((part) => part.moduleId === moduleId);
const onNet = (partId: string, pinId: string) => project.nets.find((net) => net.nodes.some((node) => node.partId === partId && node.pinId === pinId));

it('normalizes every new purchased module through the production schema', () => {
  for (const input of [...t2ElectronicsModules(), ...t2LightingModules(), ...t2HarnessModules()]) {
    expect(() => normalizeModule(input, 'project'), String(input.id)).not.toThrow();
  }
});

it('keeps mass variants local to T2 and preserves the purchased mechanical interfaces', () => {
  const variants = [
    [T2_ESP32, 'controller.espressif.esp32-devkitc-32ue'],
    [T2_DRIVER, 'driver.adafruit.pca9685-815-revc'],
    [T2_IMU, 'sensor.adafruit.mpu6050-3886'],
    [T2_BUCK, 'power.pololu.d24v50f5-2851'],
    [T2_ANTENNA, 'comms.antenna.taoglas-fxp73-ufl'],
    [T2_PI, 'controller.raspberry-pi.zero-2w-carrier'],
  ];
  const originals = variants.map(([, id]) => structuredClone(BUILTIN_CATALOG.find((item) => item.id === id)!));
  const modules = t2ElectronicsModules().map((input) => normalizeModule(input, 'project'));
  for (const [id, sourceId] of variants) {
    const def = modules.find((item) => item.id === id)!;
    const original = BUILTIN_CATALOG.find((item) => item.id === sourceId)!;
    expect(def.geometry, id).toEqual(original.geometry);
    expect(def.ports, id).toEqual(original.ports);
    expect(def.mass_g, id).toBeGreaterThan(0);
    expect(def.specs.mass_note, id).toBeTruthy();
    expect(def.specs.mass_source, id).toMatch(/^https:\/\//);
    expect(original, sourceId).toEqual(originals.find((item) => item.id === sourceId));
    expect(modules.some((item) => item.id === sourceId)).toBe(false);
  }
});

describe('Tripod T2 real electrical interfaces', () => {
  beforeAll(prepare, 240_000);
  afterAll(() => { if (directory) rmSync(directory, { recursive: true, force: true }); });
  it('uses actual purchased RGB strips and a separate typed NeoDriver rather than passive trim', () => {
    const ring = byModule(LIGHTING.ring);
    const inserts = byModule(LIGHTING.strip);
    expect(ring).toHaveLength(1);
    expect(inserts).toHaveLength(LIGHTING.front_pixels + LIGHTING.shin_pixels);
    expect(Number(lookup(ring[0].moduleId)!.specs.pixels) + inserts.length).toBe(LIGHTING.pixels);
    expect(byModule(LIGHTING.driver)).toHaveLength(1);
    for (const part of [...ring, ...inserts]) {
      const def = lookup(part.moduleId)!;
      expect(def.manufacturing).toBeUndefined();
      expect(def.geometry.primitives.some((primitive) => primitive.material === 'emissive')).toBe(true);
      for (const pin of ['5V', 'GND', 'DIN']) expect(onNet(part.id, pin), `${part.name}.${pin}`).toBeDefined();
    }
    const data = project.nets.filter((net) => net.name.startsWith('LIGHT_DATA_'));
    expect(data).toHaveLength(8);
    expect(data.every((net) => net.nodes.length === 2)).toBe(true);
    expect(byModule(LED_CAPACITOR)).toHaveLength(1);
  });

  it('separates three servo rails, logic power and the protected light supply', () => {
    const supplies = byModule(T2_UBEC);
    expect(supplies).toHaveLength(3);
    expect(byModule(T2_FUSE)).toHaveLength(1);
    const rails = supplies.map((part) => onNet(part.id, 'OUT+')!);
    expect(new Set(rails.map((net) => net.id)).size).toBe(3);
    for (const rail of rails) {
      const servoNodes = rail.nodes.filter((node) => node.pinId === 'V+' && project.parts.find((part) => part.id === node.partId)?.moduleId === 'motor.servo.ds3218');
      expect(servoNodes).toHaveLength(3);
      expect(rail.nodes.filter((node) => lookup(project.parts.find((part) => part.id === node.partId)!.moduleId)!.pins?.find((pin) => pin.id === node.pinId)?.kind === 'power_out')).toHaveLength(1);
    }
    const neo = byModule(LIGHTING.driver)[0];
    expect(onNet(neo.id, '5VIN')?.name).toBe('LIGHT_5V');
    const pi = byModule(T2_PI)[0];
    expect(onNet(pi.id, '5V')?.name).toBe('LOGIC_5V');
    expect(onNet(pi.id, '5V')?.id).not.toBe(onNet(neo.id, '5VIN')?.id);
    const bad = new Set(['net.overvoltage', 'net.multiple_sources', 'net.output_conflict', 'part.unpowered', 'part.no_ground']);
    expect(runChecks(project, lookup).filter((issue) => bad.has(issue.code))).toEqual([]);
  });

  it('maps each of nine actual servo signals to its own PCA9685 channel', () => {
    const driver = byModule(T2_DRIVER)[0];
    expect(driver).toBeDefined();
    for (let leg = 0; leg < 3; leg++) for (const segment of ['coxa', 'femur', 'tibia'] as const) {
      const servo = project.parts.find((part) => part.name === `T${leg + 1} ${segment} servo`)!;
      const net = onNet(servo.id, 'SIG')!;
      expect(net.nodes).toContainEqual({ partId: driver.id, pinId: `PWM${t2Channel(leg, segment)}` });
      expect(net.nodes).toHaveLength(2);
    }
  });

  it('connects the real camera CSI contacts through the official standard-to-mini mapping', () => {
    const pi = byModule(T2_PI)[0], camera = byModule(T2_CAMERA)[0];
    expect(pi).toBeDefined();
    expect(camera).toBeDefined();
    CSI_ADAPTER.forEach((piPin, i) => {
      expect(onNet(camera.id, `CSI${i + 1}`)?.nodes).toContainEqual({ partId: pi.id, pinId: `CSI${piPin}` });
    });
    expect(onNet(camera.id, 'CSI15')?.nodes).toContainEqual({ partId: pi.id, pinId: 'CSI22' });
    expect(onNet(camera.id, 'CSI1')?.name).toBe('GND');
  });

  it('powers the purchased range carrier from 3.3 V and leaves unshifted signals unused', () => {
    const sensor = byModule(RANGE.module)[0];
    expect(sensor).toBeDefined();
    expect(onNet(sensor.id, 'VIN')?.name).toBe('CONTROL_3V3');
    expect(onNet(sensor.id, 'GND')?.name).toBe('GND');
    expect(onNet(sensor.id, 'SDA')?.name).toBe('I2C_SDA');
    expect(onNet(sensor.id, 'SCL')?.name).toBe('I2C_SCL');
    for (const pin of ['VDD', 'XSHUT', 'GPIO1']) expect(onNet(sensor.id, pin)).toBeUndefined();
  });

  it('ships attached 3D service loops with retained length and live moving-part ties', () => {
    const wires = project.parts.filter(isRouted);
    expect(wires.length).toBeGreaterThan(30);
    const servoWires = wires.filter((part) => /service loop|external star pair/.test(part.name));
    expect(servoWires).toHaveLength(18);
    expect(servoWires.every((wire) => (wire.length ?? 0) > 0)).toBe(true);
    for (const wire of wires) expect(routeTies(project, lookup, wire)).toHaveLength(wire.route!.length);
    expect(servoWires.some((wire) => wire.route!.some((point) => project.parts.find((part) => part.id === point.partId)?.name === 'T1 femur plate'))).toBe(true);
  });
});
