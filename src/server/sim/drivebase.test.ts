import { expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import { applyCommand } from '@core/commands';
import { baseTargets, resolveDriveBase, type DriveBase, type DriveWheel } from '@core/drivebase';
import { buildMjcf } from '@core/mjcf';
import { createProject } from '@core/project';
import type { ModuleDef, PartInstance, Project, Vec3 } from '@core/types';
import { simulateMotion } from './SimEngine';
import { DriveService } from './DriveService';
import { localDrive } from './DriveApi';
import type { ProjectStore } from '../store';

const radius = 35;
const axle: Vec3 = [0, 1, 0];
const vertical: Vec3 = [0, 0, 1];
const corners: Vec3[] = [[55, 45, radius], [55, -45, radius], [-55, 45, radius], [-55, -45, radius]];

function rig(kind: DriveBase['kind']) {
  const defs = new Map<string, ModuleDef>();
  const project = createProject(kind);
  const part = (id: string, position: Vec3, def: Partial<ModuleDef>): PartInstance => {
    defs.set(id, { id, name: id, source: 'project', domain: 'mechanical', category: 'structure', specs: {}, geometry: { primitives: [] }, ...def } as ModuleDef);
    const item: PartInstance = { id, name: id, moduleId: id, position, rotation: [0, 0, 0] };
    project.parts.push(item);
    return item;
  };
  part('frame', [0, 0, 0], {
    mass_g: 500,
    geometry: { primitives: [{ shape: { type: 'box', size: [145, 62, 6] }, position: [0, 0, 2 * radius + 8] }] },
    ports: corners.map((position, i) => ({ id: `corner${i}`, kind: 'axis', position, axis: kind === 'steered' && i < 2 ? vertical : axle })),
    specs: { stall_torque_Nm: 1, speed_dps: 360 },
  });
  const wheels = corners.map((position, i): DriveWheel => {
    part(`wheel${i}`, position, {
      category: 'wheel',
      mass_g: 100,
      specs: { width_mm: 22, stall_torque_Nm: 1, no_load_rpm: 200 },
      geometry: { primitives: [{ shape: { type: 'cylinder', radius, height: 22 }, rotation: [-90, 0, 0] }] },
      ports: [{ id: 'axle', kind: 'axis', position: [0, 0, 0], axis: axle }],
    });
    const steering = kind === 'steered' && i < 2 ? `steering${i}` : undefined;
    if (steering) {
      part(`knuckle${i}`, position, { mass_g: 35, ports: [
        { id: 'axle', kind: 'axis', position: [0, 0, 0], axis: axle },
        { id: 'pivot', kind: 'axis', position: [0, 0, 0], axis: vertical },
      ] });
      project.mates.push({ id: steering, offset: 0, flip: false, angle: 0, a: { partId: 'frame', portId: `corner${i}` }, b: { partId: `knuckle${i}`, portId: 'pivot' }, joint: { type: 'revolute', name: steering, value: 0, min: -45, max: 45, actuator: 'frame' } });
    }
    const joint = `spin${i}`;
    project.mates.push({
      id: joint, offset: 0, flip: false, angle: 0, a: steering ? { partId: `knuckle${i}`, portId: 'axle' } : { partId: 'frame', portId: `corner${i}` }, b: { partId: `wheel${i}`, portId: 'axle' },
      joint: { type: 'continuous', name: joint, value: 0, actuator: `wheel${i}` },
    });
    return { joint, radius_mm: radius, ...(steering ? { steering } : {}), ...(kind === 'mecanum' ? { roller: (i === 0 || i === 3 ? -1 : 1) as 1 | -1 } : {}) };
  });
  const lookup = (id: string) => defs.get(id);
  const saved: Project = applyCommand(project, { type: 'driveBase.set', base: { kind, wheels } }, lookup).project;
  return { project: saved, lookup };
}

it('gets lateral mecanum motion from passive rollers and measured contact', async () => {
  const { project, lookup } = rig('mecanum');
  const base = resolveDriveBase(project, lookup)!;
  const { targets, rates } = baseTargets(base, { forward_m_s: 0, left_m_s: 0.13, yaw_rad_s: 0 });
  expect(Object.values(rates).map(Math.sign)).toEqual([-1, 1, 1, -1]);
  const model = buildMjcf(project, lookup);
  expect(model.xml).toContain('class="wheel_roller" type="ellipsoid"');
  const run = await simulateMotion(model, () => targets, 2, rates);
  expect(run).toMatchObject({ fell: false });
  expect(run.left_mm, JSON.stringify(run)).toBeGreaterThan(80);
  expect(Math.abs(run.forward_mm)).toBeLessThan(35);
});

it('steers the inside wheel farther and turns a chassis under physics', async () => {
  const { project, lookup } = rig('steered');
  const base = resolveDriveBase(project, lookup)!;
  const velocity = { forward_m_s: 0.14, left_m_s: 0, yaw_rad_s: 0.8 };
  const { targets, rates } = baseTargets(base, velocity);
  expect(targets.steering0).toBeGreaterThan(targets.steering1);
  expect(rates.spin3).toBeGreaterThan(rates.spin2);
  expect(() => baseTargets(base, { ...velocity, forward_m_s: 0 })).toThrow(/forward or reverse/);
  const run = await simulateMotion(buildMjcf(project, lookup), () => targets, 2, rates);
  expect(run.fell).toBe(false);
  expect(run.forward_mm, JSON.stringify(run)).toBeGreaterThan(90);
  expect(run.turned_deg, JSON.stringify(run)).toBeGreaterThan(20);
});

it('cancels a live drive stopped while collision shapes are being prepared', async () => {
  const { project, lookup } = rig('differential');
  const store = Object.assign(new EventEmitter(), { project, lookup }) as unknown as ProjectStore;
  let releaseShape!: () => void;
  let markStarted!: () => void;
  const shapeReady = new Promise<void>((resolve) => { releaseShape = resolve; });
  const shapeStarted = new Promise<void>((resolve) => { markStarted = resolve; });
  let begins = 0;
  const drive = new DriveService(store, { ...localDrive, start: (model) => { begins++; return localDrive.start(model); } }, {
    async of() {
      markStarted();
      await shapeReady;
      return {};
    },
  });
  const start = drive.start();
  await shapeStarted;
  drive.stop();
  releaseShape();
  await expect(start).rejects.toThrow(/canceled/);
  expect(begins).toBe(0);
  expect(drive.running).toBe(false);
});
