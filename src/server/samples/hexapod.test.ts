import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { boardCircuit } from '@core/boardCircuit';
import { atRest, type MotionRun } from '@core/drive';
import { buildMjcf } from '@core/mjcf';
import { buildBom, totalMass } from '@core/checks';
import { chainTo, pointAt } from '@core/ik';
import { joints } from '@core/joints';
import { motionDuration, motionJoints, motionOf, motionSpeeds, valuesAt } from '@core/motion';
import { PCB_RULES, pcbPads, ratsnest } from '@core/pcb';
import { generatePinMap, pinAssignments } from '@core/pinmap';
import { makeLookup } from '@core/project';
import { WALK } from '@core/samples/hexapod';
import { GAIT, LEGS, STANCE, TRAVEL } from '@core/samples/hexapod/dims';
import { channelOf } from '@core/samples/hexapod/electronics';
import type { Issue, ModuleLookup, Project } from '@core/types';
import { InterferenceAnalyzer } from '../diagnostics/InterferenceAnalyzer';
import { JointSweepAnalyzer } from '../diagnostics/JointSweepAnalyzer';
import { MotionSweep } from '../diagnostics/MotionSweep';
import { PhysicsAnalyzer } from '../diagnostics/PhysicsAnalyzer';
import { ruleAnalyzer } from '../diagnostics/RuleAnalyzer';
import { localEda } from '../eda/Eda';
import { localKernel } from '../kernel/Kernel';
import { simulateMotion } from '../sim/SimEngine';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { SampleService } from './SampleService';

/**
 * The reference hexapod, built from scratch by the real kernel and checked the way the
 * app checks any design. This is the project the software is debugged against: when a
 * change breaks the robot, it shows here first.
 */

let dataDir: string;
let project: Project;
let lookup: ModuleLookup;
let interference: InterferenceAnalyzer;
const never = () => false;

/** Set HEXAPOD_REPORT to a file path to get the findings written out while designing. */
const report = (name: string, data: unknown) => {
  if (process.env.HEXAPOD_REPORT) writeFileSync(`${process.env.HEXAPOD_REPORT}.${name}.json`, JSON.stringify(data, null, 1));
};

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-hexapod-'));
  const store = new ProjectStore(dataDir);
  const solids = new SolidService(store, localKernel, dataDir);
  project = await new SampleService(store, solids, localEda).buildHexapod();
  lookup = makeLookup(project, store.libraryLookup);
  interference = new InterferenceAnalyzer(localKernel, (f) => solids.assetsFor(f));
}, 300_000);

afterAll(() => {
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* Windows may still hold the watched folder for a moment */
  }
});

describe('sample: Hexapod H1', () => {
  it('is a body and six legs of three joints each', () => {
    const names = project.assemblies.filter((a) => !a.parentId).map((a) => a.name);
    expect(names).toEqual(['Body', ...LEGS.map((l) => `Leg ${l.id} (${l.label})`)]);
    const all = joints(project);
    expect(all).toHaveLength(18);
    for (const leg of LEGS) {
      for (const [segment, travel] of Object.entries(TRAVEL)) {
        const joint = all.find((m) => m.joint.name === `${leg.id} ${segment}`)!.joint;
        expect([joint.min, joint.max, joint.value]).toEqual([travel[0], travel[1], 0]);
        expect(lookup(project.parts.find((p) => p.id === joint.actuator)!.moduleId)!.id).toBe('motor.servo.ds3218');
      }
    }
  });

  it('stands on the ground with every foot the same distance from its hip', () => {
    const feet = project.parts.filter((p) => p.moduleId === 'hexapod.foot');
    expect(feet).toHaveLength(6);
    for (const [i, foot] of feet.entries()) {
      expect(foot.position[2]).toBeCloseTo(8, 2); // an 8 mm ball: its sole is on z = 0
      expect(Math.hypot(foot.position[0] - LEGS[i].at[0], foot.position[1] - LEGS[i].at[1])).toBeCloseTo(120, 2);
    }
  });

  it('has no two parts in the same space', async () => {
    const issues = await interference.analyze(project, lookup, never);
    report('interference', issues);
    expect(issues.map((i: Issue) => i.message)).toEqual([]);
  }, 600_000);

  it('passes the design rules', () => {
    const issues = ruleAnalyzer.analyze(project, lookup, never) as Issue[];
    report('rules', issues);
    expect(issues.filter((i) => i.severity !== 'info').map((i) => i.message)).toEqual([]);
  });

  it('is wired: two servo rails, a logic rail, I²C to both drivers, and one driver channel per joint', () => {
    const net = (name: string) => project.nets.find((n) => n.name === name)!;
    const pins = (name: string) => net(name).nodes.map((nd) => `${nd.partId}.${nd.pinId}`);
    expect(project.nets).toHaveLength(12 + 18);
    for (const rail of ['+6V_LEFT', '+6V_RIGHT']) expect(pins(rail).filter((p) => p.endsWith('.V+'))).toHaveLength(10); // nine servos and their driver board
    expect(pins('I2C_SDA')).toHaveLength(4);
    const esp32 = project.parts.find((p) => p.moduleId === 'controller.esp32-devkit-v1')!;
    const assigned = Object.fromEntries(pinAssignments(project, lookup, esp32.id).map((a) => [a.define, a.gpio]));
    expect(assigned).toEqual({ PIN_I2C_SDA: '21', PIN_I2C_SCL: '22', PIN_SERVO_EN: '25', PIN_IMU_INT: '34', PIN_ESP_TO_PI: '17', PIN_PI_TO_ESP: '16' });
    // every joint's servo is on its own channel of the driver on its side
    const seen = new Set<string>();
    for (const m of joints(project)) {
      const [leg, segment] = m.joint.name.split(' ') as [string, 'coxa' | 'femur' | 'tibia'];
      const signal = net(`${leg}_${segment.toUpperCase()}`).nodes.find((nd) => nd.partId !== m.joint.actuator)!;
      expect(signal.pinId).toBe(`PWM${channelOf(leg, segment).channel}`);
      expect(project.parts.find((p) => p.id === signal.partId)!.name).toContain(leg[0] === 'L' ? 'left' : 'right');
      seen.add(`${signal.partId}.${signal.pinId}`);
    }
    expect(seen.size).toBe(18);
    expect(Object.keys(project.pcb.placements)).toHaveLength(6);
  });

  it('has a carrier board that is routed, keeps the fabrication rules and can be ordered', async () => {
    // every connection between the six modules on the board is copper now
    expect(ratsnest(project, lookup)).toEqual([]);
    expect(project.pcb.traces.length).toBeGreaterThan(20);
    for (const via of project.pcb.vias) expect([via.drill, via.diameter]).toEqual([PCB_RULES.viaDrill, PCB_RULES.viaDiameter]);
    const widths = (net: string) => project.pcb.traces.filter((t) => t.netId === project.nets.find((n) => n.name === net)!.id).map((t) => t.width);
    expect(Math.max(...widths('GND'))).toBeCloseTo(PCB_RULES.powerWidth, 2);
    expect(Math.max(...widths('I2C_SDA'))).toBeCloseTo(PCB_RULES.signalWidth, 2);
    // all copper stays on the board
    for (const t of project.pcb.traces) for (const [x, y] of t.points) expect(x > 0 && x < project.pcb.width && y > 0 && y < project.pcb.height).toBe(true);

    const circuit = boardCircuit(project, lookup);
    const problems = await localEda.check(circuit, project.pcb);
    report('board', { traces: project.pcb.traces.length, vias: project.pcb.vias.length, problems });
    expect(problems).toEqual([]);

    const files = await localEda.gerbers(circuit);
    expect(Object.keys(files)).toHaveLength(10);
    const drill = Object.entries(files).find(([name]) => name.endsWith('.drl'))![1];
    expect((drill.match(/^X-?[\d.]+Y-?[\d.]+$/gm) ?? []).length).toBe(pcbPads(project, lookup).length + project.pcb.vias.length);
    if (process.env.HEXAPOD_REPORT) for (const [name, text] of Object.entries(files)) writeFileSync(`${process.env.HEXAPOD_REPORT}.${name}`, text);
  }, 300_000);

  it('carries firmware for both computers, written from the same numbers as the model', () => {
    const files = (moduleId: string) => {
      const part = project.parts.find((p) => p.moduleId === moduleId)!;
      return Object.fromEntries(project.firmware.filter((f) => f.partId === part.id).map((f) => [f.path, f.content]));
    };
    const esp = files('controller.esp32-devkit-v1');
    expect(Object.keys(esp).sort()).toEqual(['config.h', 'gait.h', 'kinematics.h', 'main.ino', 'servos.h']);
    expect(esp['config.h']).toContain('{100.0f, 62.0f, 45.0f, 0, 0},  // L1 front left');
    expect(esp['config.h']).toContain('{-100.0f, -62.0f, -135.0f, 1, 6},  // R3 rear right');
    expect(esp['config.h']).toContain(`FEMUR_MIN = ${TRAVEL.femur[0].toFixed(1)}f, FEMUR_MAX = ${TRAVEL.femur[1].toFixed(1)}f`);
    expect(Object.keys(files('controller.raspberry-pi-zero-2w')).sort()).toEqual(['main.py', 'planner.py']);
    if (process.env.HEXAPOD_REPORT) {
      // the sketch as the toolchain would see it, for compiling by hand while designing
      const dir = `${process.env.HEXAPOD_REPORT}-sketch/main`;
      mkdirSync(dir, { recursive: true });
      const esp32 = project.parts.find((p) => p.moduleId === 'controller.esp32-devkit-v1')!;
      for (const [path, content] of Object.entries({ ...esp, 'pins.h': generatePinMap(project, lookup, esp32.id) })) writeFileSync(join(dir, path), content);
      const pi = project.parts.find((p) => p.moduleId === 'controller.raspberry-pi-zero-2w')!;
      for (const [path, content] of Object.entries({ ...files('controller.raspberry-pi-zero-2w'), 'pins.py': generatePinMap(project, lookup, pi.id) })) writeFileSync(join(`${process.env.HEXAPOD_REPORT}-sketch`, path), content);
    }
  });

  it('can move every joint through its whole travel without jamming', async () => {
    const sweep = new JointSweepAnalyzer(interference);
    const reports = await sweep.sweep(project, lookup);
    report('travel', reports);
    expect(reports.filter((r) => r.collisions.length).map((r) => `${r.name}: ${r.collisions.map((c) => `${c.value}° ${c.hit.a}×${c.hit.b} ${c.hit.volume_mm3}`).join(', ')}`)).toEqual([]);
  }, 1_800_000);

  it('has a walk: the tripod gait of the firmware, as a motion every servo can follow', () => {
    const walk = motionOf(project, WALK);
    expect(walk.loop).toBe(true);
    expect(motionDuration(walk)).toBe(GAIT.period);
    expect(motionJoints(walk)).toHaveLength(18);
    expect(valuesAt(walk, GAIT.period)).toEqual(valuesAt(walk, 0)); // it ends where it starts
    // How high each foot is at a moment, worked out on the model's own joints.
    const feet = project.parts.filter((p) => p.moduleId === 'hexapod.foot');
    const heights = (at: number) =>
      feet.map((foot) => {
        const chain = chainTo(project, lookup, foot.id);
        const pose = valuesAt(walk, at);
        return pointAt(chain, new Vector3(foot.position[0], foot.position[1], 0), chain.map((l) => pose[l.mate.id])).z;
      });
    const lifted = (at: number) => LEGS.filter((_, i) => heights(at)[i] > 5).map((leg) => leg.id);
    // one tripod carries the robot while the other swings, at the height the firmware lifts to
    expect(lifted(GAIT.period * 0.25)).toEqual(['L2', 'R1', 'R3']);
    expect(lifted(GAIT.period * 0.75)).toEqual(['L1', 'L3', 'R2']);
    for (const [i, z] of heights(GAIT.period * 0.25).entries()) expect(z).toBeCloseTo(['L2', 'R1', 'R3'].includes(LEGS[i].id) ? STANCE.lift : 0, 0);
    // no servo is asked to turn faster than a DS3218 can (375 °/s without load)
    const fastest = Math.max(...motionSpeeds(walk).map((s) => s.speed));
    report('walk', { fastest, keyframes: walk.keyframes });
    expect(fastest).toBeLessThan(375);
    expect((ruleAnalyzer.analyze(project, lookup, never) as Issue[]).filter((i) => i.code.startsWith('motion.'))).toEqual([]);
  });

  it('walks without any part touching another', async () => {
    const found = await new MotionSweep(interference).check(project, lookup, motionOf(project, WALK));
    report('walk-collisions', found);
    expect(found.complete).toBe(true);
    expect(found.collisions.map((c) => `${c.at} s: ${c.hit.a}×${c.hit.b} ${c.hit.volume_mm3}`)).toEqual([]);
  }, 1_800_000);

  it('stands in the physics engine, every servo holding its joint with torque to spare', async () => {
    const physics = new PhysicsAnalyzer();
    const stand = await physics.stand(project, lookup);
    report('stand', stand);
    expect(stand.fell).toBe(false);
    expect(stand.dropped_mm).toBeLessThan(8);
    expect(stand.tilt_deg).toBeLessThan(2);
    expect(stand.joints).toHaveLength(18);
    // six femur servos carry the robot: each well inside its stall torque, none idle
    for (const j of stand.joints.filter((x) => x.name.endsWith('femur'))) {
      expect(j.load_pct).toBeGreaterThan(5);
      expect(j.load_pct).toBeLessThan(70);
    }
    expect(await physics.analyze(project, lookup)).toEqual([]);
  }, 120_000);

  it('walks in the physics engine: its gait motions move the body and keep it on its feet', async () => {
    const model = buildMjcf(atRest(project, lookup), lookup);
    const runs: Record<string, unknown> = {};
    for (const name of [WALK, 'Walk backward', 'Turn left', 'Turn right']) {
      const motion = motionOf(project, name);
      runs[name] = await simulateMotion(model, (t) => valuesAt(motion, t % motionDuration(motion)), 4);
    }
    report('physics-walk', runs);
    const [ahead, back, left, right] = Object.values(runs) as MotionRun[];
    for (const run of [ahead, back, left, right]) {
      expect(run.fell).toBe(false);
      expect(run.tilt_max_deg).toBeLessThan(5);
      expect(run.peak_load_pct).toBeLessThan(80);
    }
    // Five cycles of two 50 mm steps: half a metre, with little lost to slipping and none to the side.
    expect(ahead.forward_mm).toBeGreaterThan(400);
    expect(ahead.forward_mm).toBeLessThan(520);
    expect(Math.abs(ahead.left_mm)).toBeLessThan(30);
    expect(back.forward_mm).toBeLessThan(-400);
    // Five cycles of two 12° steps, on the spot.
    expect(left.turned_deg).toBeGreaterThan(90);
    expect(right.turned_deg).toBeLessThan(-90);
    expect(Math.hypot(left.forward_mm, left.left_mm)).toBeLessThan(30);
  }, 120_000);

  it('lists what to buy and what to make, at a weight the servos can carry', () => {
    const bom = buildBom(project, lookup);
    report('bom', bom);
    const count = (id: string) => bom.find((l) => l.moduleId === id)?.quantity ?? 0;
    expect(count('motor.servo.ds3218')).toBe(18);
    expect(count('transmission.horn.servo-25t-disc')).toBe(18);
    expect(count('bearing.ball.f693zz')).toBe(18);
    expect(bom.filter((l) => l.sourcing === 'make').map((l) => l.name).sort()).toEqual(
      ['Bottom plate', 'Camera mast', 'Controller board (PCB)', 'Coxa bracket', 'Femur frame (bearing side)', 'Femur plate (drive side)', 'Foot', 'Tibia', 'Top plate'].sort(),
    );
    const mass = totalMass(bom);
    expect(mass).toBeGreaterThan(2000);
    expect(mass).toBeLessThan(2600);
  });
});
