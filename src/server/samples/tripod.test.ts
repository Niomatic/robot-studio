import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import { joints, poseAt, rigidGroups } from '@core/joints';
import { buildMjcf } from '@core/mjcf';
import { poseMatrix } from '@core/math';
import { valuesAt } from '@core/motion';
import { drawingIssues } from '@core/drawing/checks';
import { makingIssues } from '@core/making';
import { TRIPOD, buildTripod, tripodModules } from '@core/samples/tripod';
import { LEGS } from '@core/samples/tripod/dims';
import { TRAVEL } from '@core/samples/tripod/mechanics';
import type { ModuleLookup, Project } from '@core/types';
import { localKernel } from '../kernel/Kernel';
import { SolidService } from '../solids/SolidService';
import { InterferenceAnalyzer } from '../diagnostics/InterferenceAnalyzer';
import { JointSweepAnalyzer } from '../diagnostics/JointSweepAnalyzer';
import { PhysicsAnalyzer } from '../diagnostics/PhysicsAnalyzer';
import { localDrive } from '../sim/DriveApi';
import { PhysicsShapes } from '../sim/PhysicsShapes';
import { ProjectStore } from '../store';
import { simulateMotion } from '../sim/SimEngine';
import { WireService } from '../wires/WireService';

let dir: string;
let project: Project;
let lookup: ModuleLookup;
let interference: InterferenceAnalyzer;
let solids: SolidService;
let wires: WireService;

const report = (name: string, value: unknown) => {
  if (process.env.TRIPOD_REPORT) writeFileSync(`${process.env.TRIPOD_REPORT}.${name}.json`, JSON.stringify(value, null, 2));
};

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'robot-studio-t2-mechanics-'));
  const store = new ProjectStore(dir);
  solids = new SolidService(store, localKernel, dir);
  project = createProject(TRIPOD.name);
  const run = (cmd: Command) => {
    const result = applyCommand(project, cmd, store.libraryLookup);
    project = result.project;
    return result.result;
  };
  for (const input of tripodModules()) run({ type: 'module.define', module: input.solid ? (await solids.prepare(input)).def : input });
  buildTripod(run, () => ({ project, lookup: makeLookup(project, store.libraryLookup) }));
  lookup = makeLookup(project, store.libraryLookup);
  store.adopt(project, 'isolated-t2-mechanical-test');
  wires = new WireService(store, solids, dir);
  interference = new InterferenceAnalyzer(localKernel, () => ({}));
  report('project', project);
}, 240_000);

afterAll(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

describe('Tripod T2 mechanical engineering sample', () => {
  it('has three complete driven legs, nine passive bearing journals and one connected mechanism', () => {
    expect(joints(project)).toHaveLength(9);
    expect(project.parts.filter((part) => part.moduleId === 'motor.servo.ds3218')).toHaveLength(9);
    expect(project.parts.filter((part) => part.moduleId === 'bearing.ball.f693zz')).toHaveLength(9);
    expect(project.parts.filter((part) => part.moduleId.startsWith('tripod.pivot-'))).toHaveLength(9);
    expect(project.parts.filter((part) => part.moduleId === 'tripod.inner-ring-shim')).toHaveLength(9);
    for (const { joint } of joints(project)) {
      const segment = joint.name.split(' ')[1] as keyof typeof TRAVEL;
      expect([joint.min, joint.max]).toEqual(TRAVEL[segment]);
      expect(joint.actuator).toBeTruthy();
    }
    const model = buildMjcf(project, lookup);
    expect(model.roots).toHaveLength(1);
    expect(model.joints).toHaveLength(9);
    report('model', { roots: model.roots, mass_kg: model.mass_kg, notes: model.notes });
    expect(project.motions.map((motion) => motion.name)).toEqual(['Body breathe', 'Survey turn', 'Body lean']);
    expect(project.firmware.map((file) => file.path).sort()).toEqual(['commands.h', 'drivers.h', 'main.ino', 'main.py', 'poses.h']);
    expect(project.description).toContain('dynamic walking and hardware endurance remain unvalidated');
  });

  it('keeps all soles fixed under each supported body transform and within servo speed limits', () => {
    const feet = project.parts.filter((part) => part.moduleId === 'hexapod.foot');
    project.motions.forEach((motion, index) => {
      expect(motion.keyframes).toHaveLength(17);
      expect(motion.keyframes.at(-1)!.joints).toEqual(motion.keyframes[0].joints);
      const seconds = motion.keyframes.at(-1)!.at;
      motion.keyframes.forEach((frame, n) => {
        const values = Object.fromEntries(joints(project).map((mate) => [mate.id, frame.joints[mate.id] ?? frame.joints[mate.joint.name]]));
        const poses = poseAt(project, lookup, values);
        for (const foot of feet) {
          const sole = new Vector3(foot.position[0], foot.position[1], 0);
          const local = sole.clone().applyMatrix4(poseMatrix(foot.position, foot.rotation).invert());
          const moved = local.applyMatrix4(poseMatrix(poses.get(foot.id)!.position, poses.get(foot.id)!.rotation));
          const phase = frame.at / seconds * Math.PI * 2;
          if (index === 0) moved.z += 8 * (1 - Math.cos(phase)) / 2;
          if (index === 1) moved.applyAxisAngle(new Vector3(0, 0, 1), 5 * Math.PI / 180 * Math.sin(phase));
          if (index === 2) moved.sub(new Vector3(0, 0, 125)).applyAxisAngle(new Vector3(1, 0, 0), 3 * Math.PI / 180 * Math.sin(phase)).add(new Vector3(0, 0, 125));
          expect(moved.distanceTo(sole), `${motion.name}, frame ${n}, ${foot.name}`).toBeLessThan(.1);
        }
        for (const mate of joints(project)) {
          const value = values[mate.id];
          expect(value).toBeGreaterThanOrEqual(mate.joint.min);
          expect(value).toBeLessThanOrEqual(mate.joint.max);
          if (n) {
            const previous = motion.keyframes[n - 1];
            const before = previous.joints[mate.id] ?? previous.joints[mate.joint.name];
            expect(Math.abs(value - before) / (frame.at - previous.at)).toBeLessThan(20);
          }
        }
      });
    });
  });

  it('puts all three feet on the ground and locates them at the designed support triangle', () => {
    const feet = project.parts.filter((part) => part.moduleId === 'hexapod.foot');
    expect(feet).toHaveLength(3);
    for (const [i, foot] of feet.entries()) {
      expect(foot.position[2]).toBeCloseTo(8, 2);
      expect(Math.hypot(foot.position[0], foot.position[1])).toBeCloseTo(195, 2);
      expect(Math.hypot(foot.position[0] - LEGS[i].at[0], foot.position[1] - LEGS[i].at[1])).toBeCloseTo(120, 2);
    }
  });

  it('contains no solid interference, including its mounting hardware and battery', async () => {
    const issues = await interference.analyze(project, lookup, () => false);
    report('interference', issues);
    expect(issues.map((issue) => issue.message)).toEqual([]);
  }, 600_000);

  it('clears the declared travel of each real joint', async () => {
    const reports = await new JointSweepAnalyzer(interference).sweep(project, lookup);
    report('travel', reports);
    expect(reports.flatMap((r) => r.collisions.map((c) => `${r.name} at ${c.value}: ${c.hit.a}/${c.hit.b}, ${c.hit.volume_mm3} mm³`))).toEqual([]);
  }, 600_000);

  it('retains real shin-pixel adhesive clearance after the FK round trip at a combined travel corner', async () => {
    const values = Object.fromEntries(joints(project).map((mate) => [mate.id, mate.joint.name.endsWith('coxa') ? 25 : -25]));
    const poses = poseAt(project, lookup, values);
    for (const leg of LEGS) {
      const pair = project.parts.filter((part) => part.name === `${leg.id} curved shin guard` || part.name === `${leg.id} shin light`);
      expect(pair).toHaveLength(2);
      const { hits } = await interference.check(pair.map((part) => ({ id: part.id, def: lookup(part.moduleId)!, pose: poses.get(part.id)! })), () => false);
      expect(hits, leg.id).toEqual([]);
    }
  }, 60_000);

  it('clears the mechanism and its custom journals when all legs reach combined travel corners', async () => {
    const movable = project.parts.filter((part) => !part.route && (lookup(part.moduleId)?.category !== 'fastener' || part.moduleId.startsWith('tripod.')));
    const rigid = rigidGroups(project);
    const failures: unknown[] = [];
    for (const coxa of TRAVEL.coxa) for (const femur of TRAVEL.femur) for (const tibia of TRAVEL.tibia) {
      const values = Object.fromEntries(joints(project).map((mate) => [mate.id, ({ coxa, femur, tibia })[mate.joint.name.split(' ')[1] as keyof typeof TRAVEL]]));
      const poses = poseAt(project, lookup, values);
      const placed = movable.map((part) => ({ id: part.id, def: lookup(part.moduleId)!, pose: poses.get(part.id)! }));
      // Every rigid interface was checked at neutral; only pairs on different links can change.
      const { hits, unbuildable } = await interference.check(placed, () => false, (a, b) => rigid.get(a) !== rigid.get(b));
      expect(unbuildable).toEqual([]);
      failures.push(...hits.map((hit) => ({ coxa, femur, tibia, hit })));
    }
    report('cover-travel', failures);
    expect(failures).toEqual([]);
  }, 600_000);

  it('clears every shared pose keyframe and remains supported while MuJoCo plays each complete motion', async () => {
    const solid = project.parts.filter((part) => !part.route && lookup(part.moduleId)?.category !== 'fastener');
    const rigid = rigidGroups(project);
    const failures: string[] = [];
    const physical: unknown[] = [];
    for (const motion of project.motions) {
      for (const frame of motion.keyframes) {
        const poses = poseAt(project, lookup, frame.joints);
        const placed = solid.map((part) => ({ id: part.id, def: lookup(part.moduleId)!, pose: poses.get(part.id)! }));
        const result = await interference.check(placed, () => false, (a, b) => rigid.get(a) !== rigid.get(b));
        expect(result.unbuildable).toEqual([]);
        failures.push(...result.hits.map((hit) => `${motion.name} at ${frame.at}: ${hit.a}/${hit.b}, ${hit.volume_mm3} mm³`));
      }
      const result = await simulateMotion(buildMjcf(project, lookup, await new PhysicsShapes(solids).of(project, lookup)), (seconds) => valuesAt(motion, seconds), motion.keyframes.at(-1)!.at);
      physical.push({ motion: motion.name, ...result });
      expect(result.fell, motion.name).toBe(false);
      expect(result.tilt_max_deg, motion.name).toBeLessThan(8);
      expect(result.peak_load_pct, motion.name).toBeLessThan(70);
    }
    report('pose-interference', failures);
    report('pose-physics', physical);
    expect(failures).toEqual([]);
  }, 600_000);

  it('has material, real manufacturing routes and tolerances on every made part', () => {
    expect(drawingIssues(project, lookup)).toEqual([]);
    expect(makingIssues(project, lookup)).toEqual([]);
    for (const def of project.customModules.filter((module) => module.manufacturing)) {
      expect(def.manufacturing?.material, def.id).toBeTruthy();
      expect(def.manufacturing?.steps?.length, def.id).toBeGreaterThan(0);
      expect(def.solid?.derived?.volume_mm3, def.id).toBeGreaterThan(0);
    }
  });

  it('routes every cable clear of solids at neutral and at supported-motion extremes without stationary jitter', async () => {
    const checks = [{ name: 'Neutral', values: {} }, ...project.motions.flatMap((motion, i) =>
      (i === 0 ? [8] : [4, 12]).map((frame) => ({ name: `${motion.name} at ${motion.keyframes[frame].at}`, values: motion.keyframes[frame].joints })) )];
    const reports: unknown[] = [];
    for (const check of checks) {
      const result = await wires.check(project, lookup, undefined, check.values);
      expect(result).toHaveLength(project.parts.filter((part) => part.route).length);
      reports.push({ pose: check.name, wires: result });
      expect(result.flatMap((wire) => wire.hits.map((hit) => `${check.name}: ${wire.name}: ${JSON.stringify(hit)}`))).toEqual([]);
      expect(result.filter((wire) => wire.short_mm > .5).map((wire) => `${check.name}: ${wire.name} short by ${wire.short_mm}`)).toEqual([]);
    }
    const first = await wires.shapes();
    expect(await wires.shapes()).toEqual(first);
    report('wires', reports);
  }, 240_000);

  it('exports each new made design as a real STEP solid and a printable mesh', async () => {
    for (const def of project.customModules.filter((module) => module.manufacturing && (!module.id.startsWith('hexapod.') || module.id === 'hexapod.tibia'))) {
      const features = def.solid!.features;
      const step = await localKernel.exportAs(features, {}, 'step');
      const stl = await localKernel.exportAs(features, {}, 'stl');
      expect(Buffer.from(step).toString('utf8')).toContain('ISO-10303-21');
      expect(Buffer.from(step).toString('utf8').match(/MANIFOLD_SOLID_BREP\(/g)?.length, `${def.id} must be one connected manufactured solid`).toBe(1);
      expect(step.byteLength, def.id).toBeGreaterThan(1000);
      expect(stl.byteLength, def.id).toBeGreaterThan(1000);
    }
  }, 240_000);

  it('stands in the MuJoCo screening model without tipping or saturating a servo', async () => {
    const stand = await new PhysicsAnalyzer(localDrive, new PhysicsShapes(solids)).stand(project, lookup, 3);
    report('standing', stand);
    expect(stand.fell).toBe(false);
    expect(stand.joints.every((joint) => joint.load_pct === undefined || joint.load_pct < 70)).toBe(true);
  }, 120_000);
});
