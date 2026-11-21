import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { boardCircuit } from '@core/boardCircuit';
import { applyCommand } from '@core/commands';
import { boardPart, staleBoards, storedBoardModule } from '@core/boardModule';
import { atRest, type MotionRun } from '@core/drive';
import { buildMjcf } from '@core/mjcf';
import { boardPhases, buildPlan, stepStatus, unfitted } from '@core/build';
import { processIssues } from '@core/processChecks';
import { buildBom, totalMass } from '@core/checks';
import { chainTo, pointAt } from '@core/ik';
import { groupCounts, groupOf } from '@core/groups';
import { joints, poseAt } from '@core/joints';
import { makingIssues } from '@core/making';
import { motionDuration, motionJoints, motionOf, motionSpeeds, valuesAt } from '@core/motion';
import { pcbPads, ratsnest } from '@core/pcb';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { pcbEngineeringReport } from '@core/pcbEngineering';
import { resolvedFootprint } from '@core/pcbFootprint';
import { codeModel, generatedFiles, generatedSource } from '@core/codegen';
import { pinAssignments } from '@core/pinmap';
import { makeLookup } from '@core/project';
import { isRouted } from '@core/routes';
import { wireLine } from '@core/wires';
import { actionCommand } from '@core/extensions';
import { REMOTE, WALK, hexapodFiles } from '@core/samples/hexapod';
import { COXA, FEMUR, GAIT, LEGS, STANCE, TRAVEL } from '@core/samples/hexapod/dims';
import { channelOf } from '@core/samples/hexapod/electronics';
import { PART } from '@core/samples/hexapod/parts';
import type { Issue, ModuleLookup, Project } from '@core/types';
import { assemblyKey, groupKey, treeRows } from '@/features/outline/treeModel';
import { WireService } from '../wires/WireService';
import { localCompute, type ComputeApi } from '../compute/ComputeApi';
import { InterferenceAnalyzer } from '../diagnostics/InterferenceAnalyzer';
import { JointSweepAnalyzer } from '../diagnostics/JointSweepAnalyzer';
import { MotionSweep } from '../diagnostics/MotionSweep';
import { PhysicsAnalyzer } from '../diagnostics/PhysicsAnalyzer';
import { localDrive } from '../sim/DriveApi';
import { PhysicsShapes } from '../sim/PhysicsShapes';
import { ruleAnalyzer } from '../diagnostics/RuleAnalyzer';
import { H1_TEST_POINTS } from '@core/samples/hexapod/pcbTestPoints';
import { TEST_POINT_SMD } from '@core/catalog/testPoints';
import { localEda } from '../eda/Eda';
import { localKernel } from '../kernel/Kernel';
import { findInterpreters } from '../python/interpreters';
import { simulateMotion } from '../sim/SimEngine';
import { DrawingService } from '../solids/DrawingService';
import { SolidService } from '../solids/SolidService';
import { ToleranceAnalyzer } from '../diagnostics/ToleranceAnalyzer';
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
let store: ProjectStore;
let solids: SolidService;
const never = () => false;
const ESP32 = 'controller.espressif.esp32-devkitc-32ue';
const PI = 'controller.raspberry-pi.zero-2w-carrier';

/** Set HEXAPOD_REPORT to a file path to get the findings written out while designing. */
const report = (name: string, data: unknown) => {
  if (process.env.HEXAPOD_REPORT) writeFileSync(`${process.env.HEXAPOD_REPORT}.${name}.json`, JSON.stringify(data, null, 1));
};

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-hexapod-'));
  store = new ProjectStore(dataDir);
  solids = new SolidService(store, localKernel, dataDir);
  project = await new SampleService(store, solids, { ...localEda, route: async (request) => {
    report('unexpected-route-request', request);
    throw new Error('Fresh H1 must match its source-guarded verified reference copper without invoking an optional router.');
  } }).buildHexapod();
  lookup = makeLookup(project, store.libraryLookup);
  interference = new InterferenceAnalyzer(localKernel, (f) => solids.assetsFor(f));
  report('project', project);
  report('source', { parts: project.parts.length, nets: project.nets.length, wires: project.parts.filter(isRouted).length, placements: Object.keys(project.pcb.placements), configuration: pcbConfiguration(project.pcb) });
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

  it('shows the board, battery and camera directly under Electronics in the robot outline', () => {
    const body = project.assemblies.find((assembly) => assembly.name === 'Body')!;
    const electronics = project.assemblies.find((assembly) => assembly.parentId === body.id && assembly.name === 'Electronics')!;
    const open = new Set([groupKey('structure'), assemblyKey('structure', body.id), groupKey('electronics')]);
    const rows = treeRows(project, open, {
      groupOf: (part) => groupOf(part, lookup(part.moduleId)),
      isFastener: (part) => lookup(part.moduleId)?.category === 'fastener',
      isBoard: (part) => !!lookup(part.moduleId)?.board,
    });
    expect(rows).toContainEqual(expect.objectContaining({ kind: 'assembly', assembly: body, open: true }));
    expect(rows).not.toContainEqual(expect.objectContaining({ kind: 'assembly', assembly: electronics }));

    const groupIndex = rows.findIndex((row) => row.kind === 'group' && row.group === 'electronics');
    const wiringIndex = rows.findIndex((row) => row.kind === 'group' && row.group === 'wiring');
    const devices = rows.slice(groupIndex + 1, wiringIndex).filter((row) => row.kind === 'part');
    for (const name of ['Controller board', 'Battery', 'Camera']) {
      const matches = devices.filter((row) => row.part.name === name);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({ depth: 1, part: { assemblyId: electronics.id } });
    }
    expect(devices.find((row) => row.part.name === 'Controller board')).toMatchObject({ board: true });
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
    expect(project.nets).toHaveLength(13 + 18);
    const drivers = project.parts.filter((part) => part.moduleId === 'driver.adafruit.pca9685-815-revc');
    expect(drivers).toHaveLength(2);
    for (const rail of ['+6V_LEFT', '+6V_RIGHT']) {
      expect(pins(rail).filter((p) => p.endsWith('.V+'))).toHaveLength(9);
      expect(net(rail).nodes.some((node) => drivers.some((driver) => driver.id === node.partId))).toBe(false);
    }
    for (const driver of drivers) expect(project.nets.some((n) => n.nodes.some((node) => node.partId === driver.id && node.pinId === 'V+'))).toBe(false);
    expect(pins('I2C_SDA')).toHaveLength(4);
    const esp32 = project.parts.find((p) => p.moduleId === ESP32)!;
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
    // Eight modules and four test pads (brief 160).
    expect(Object.keys(project.pcb.placements)).toHaveLength(8 + H1_TEST_POINTS.length);
    const pullup = project.parts.find((part) => part.moduleId === 'passive.vishay.mrs25-1k')!;
    expect(pins('+3V3')).toContain(`${pullup.id}.1`); expect(pins('SERVO_EN')).toContain(`${pullup.id}.2`);
    expect(pins('SERVO_EN')).toHaveLength(4);
    expect(pins('WIFI_RF')).toEqual(expect.arrayContaining([`${esp32.id}.ANT`, `${project.parts.find((part) => part.moduleId === 'comms.antenna.taoglas-fxp73-ufl')!.id}.RF`]));
  });

  it('uses exact sourced module interfaces, physical common-rail pads and the real chassis mounting pattern', () => {
    const expected = [ESP32, PI, 'driver.adafruit.pca9685-815-revc', 'driver.adafruit.pca9685-815-revc', 'sensor.adafruit.mpu6050-3886', 'power.pololu.d24v50f5-2851', 'connector.phoenix.mkds-1715721', 'passive.vishay.mrs25-1k', ...H1_TEST_POINTS.map(() => TEST_POINT_SMD)];
    const mounted = Object.keys(project.pcb.placements).map((id) => project.parts.find((part) => part.id === id)!);
    expect(mounted.map((part) => part.moduleId).sort()).toEqual(expected.sort());
    for (const part of mounted) expect(resolvedFootprint(lookup(part.moduleId)!).verified, part.id).toBe(true);
    expect(pcbPads(project, lookup)).toHaveLength(111 + H1_TEST_POINTS.length);
    // Each test pad lies on its rail's copper: on a track of it, or in the ground pour.
    for (const point of H1_TEST_POINTS) expect(project.nets.find((net) => net.name === point.net)!.nodes.some((node) => mounted.some((part) => part.id === node.partId && part.moduleId === TEST_POINT_SMD && project.pcb.placements[part.id].x === point.at[0] && project.pcb.placements[part.id].y === point.at[1])), point.net).toBe(true);
    const config = pcbConfiguration(project.pcb);
    expect(config.stackup).toMatchObject({ copperLayers: 2, thickness: 1.6, copperThickness: .07 });
    expect(config.holes.map((hole) => hole.at).sort()).toEqual([[20, 28], [20, 72], [140, 28], [140, 72]].sort());
    const pi = mounted.find((part) => part.moduleId === PI)!;
    expect(pcbPads(project, lookup).filter((pad) => pad.partId === pi.id && pad.pinId === '5V').map((pad) => pad.number)).toEqual(['2', '4']);
    const imu = mounted.find((part) => part.moduleId === 'sensor.adafruit.mpu6050-3886')!;
    expect(project.nets.some((net) => net.nodes.some((node) => node.partId === imu.id && node.pinId === '3VO'))).toBe(false);
    expect(lookup(ESP32)!.programmable!.upload!.note).toContain('Remove the controller completely');
  });

  it('screens every actual power neck and barrel against canonical engineering assumptions without claiming hardware validation', () => {
    const spec = project.pcb.engineering!;
    expect(spec).toMatchObject({ temperatureRise: 20, ambient: 40, minCopper: .06, minPlating: .02, widthTolerance: .2, drillTolerance: .1 });
    expect(Object.fromEntries(spec.currents.map((budget) => [project.nets.find((net) => net.id === budget.netId)!.name, budget.current]))).toEqual({ '+5V': 3.5, GND: 3.6, VBAT: 3.5, '+3V3': .05 });
    const engineering = pcbEngineeringReport(project, lookup, spec);
    report('engineering', engineering);
    expect(engineering.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(engineering.ok).toBe(true); expect(engineering.hardwareValidated).toBe(false);
    expect(engineering.summary.traces).toBe(project.pcb.traces.length);
    expect(engineering.summary.vias).toBe(project.pcb.vias.length);
    expect(engineering.summary.pads).toBe(111 + H1_TEST_POINTS.length);
    expect(engineering.notes.join(' ')).toContain('never outside 4.75–5.25 V');
    expect(engineering.physicalTestsRequired.length).toBeGreaterThan(0);
  });

  it('is wired in 3D: separate PWM signals, direct servo power pairs and three battery branches', () => {
    const wires = project.parts.filter(isRouted);
    const walk = motionOf(project, WALK);
    const lengthAt = (wire: (typeof wires)[number], values?: Record<string, number>) => {
      const poses = values ? poseAt(project, lookup, values) : undefined;
      return wireLine(project, lookup, wire, lookup(wire.moduleId)!, poses ? (id) => poses.get(id) : undefined);
    };
    // Every joint at one end of its travel, then at the other: the most a lead is ever asked to follow.
    const extremes = (['min', 'max'] as const).map((end) => Object.fromEntries(joints(project).flatMap((m) => m.joint.type === 'continuous' ? [] : [[m.id, m.joint[end]]])));
    const facts = wires.map((wire) => {
      const rest = lengthAt(wire);
      const moved = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((t) => lengthAt(wire, valuesAt(walk, t)).length_mm);
      const far = extremes.map((values) => lengthAt(wire, values).length_mm);
      return { id: wire.id, name: wire.name, module: wire.moduleId, points: wire.route.length, length_mm: rest.length_mm, tightest_bend_mm: rest.tightest_bend_mm, walking_mm: [Math.min(...moved), Math.max(...moved)], extremes_mm: far };
    });
    report('wires', facts);

    expect(wires).toHaveLength(18 + 18 + 3);
    expect(groupCounts(project, lookup).wiring).toBe(39);
    expect(wires.filter((wire) => wire.moduleId === 'wire.single.26awg')).toHaveLength(18);
    expect(wires.filter((wire) => wire.moduleId === 'wire.pair.20awg')).toHaveLength(18);
    // A servo's lead ends in the plug on the driver channel its signal is wired to.
    for (const m of joints(project)) {
      const servo = m.joint.actuator!;
      const lead = wires.find((c) => c.route[0].partId === servo && c.moduleId === 'wire.single.26awg')!;
      expect(lead, `lead of ${m.joint.name}`).toBeDefined();
      const end = lead.route[lead.route.length - 1];
      const signal = project.nets.find((n) => n.nodes.some((nd) => nd.partId === servo && nd.pinId === 'SIG'))!;
      expect(signal.nodes.some((nd) => nd.partId === end.partId && nd.pinId === end.pin), `${lead.name} ends on ${end.partId}.${end.pin}`).toBe(true);
      const power = wires.find((wire) => wire.route[0].partId === servo && wire.moduleId === 'wire.pair.20awg')!;
      expect(power, `external power pair of ${m.joint.name}`).toBeDefined();
      expect(project.parts.find((part) => part.id === power.route[power.route.length - 1].partId)!.moduleId).toBe('power.regulator.ubec-6v-10a');
    }
    // No lead is bent tighter than its kind allows, and every kind says how tightly that is.
    expect((ruleAnalyzer.analyze(project, lookup, never) as Issue[]).filter((i) => i.code.startsWith('wire.') || i.code === 'group.flex').map((i) => i.message)).toEqual([]);
    for (const f of facts.filter((x) => x.module === 'wire.single.26awg')) {
      // A standard servo's own lead is about 300 mm; the far corners may need a short extension, nothing more.
      expect(f.length_mm, f.name).toBeGreaterThan(120);
      expect(f.length_mm, f.name).toBeLessThan(420);
      // Walking moves a lead with its leg: it is neither stretched nor bunched by more than a few centimetres.
      expect(f.walking_mm[1] - f.walking_mm[0], f.name).toBeLessThan(45);
    }
  });

  it('has no lead running through a solid: every wire is clear of the parts, except where it joins one', async () => {
    // The solids are asked for through the store, so the robot has to be the one that is open in it.
    store.adopt(project, 'test');
    const wiring = new WireService(store, solids, dataDir);
    const started = Date.now();
    const reports = await wiring.check(store.project, store.lookup);
    const first = Date.now() - started;
    // While it walks: the same check at four moments of the gait, with every part where the motion has it.
    const walk = motionOf(project, WALK);
    const walking: string[] = [];
    for (const at of [0.1, 0.3, 0.5, 0.7]) {
      for (const r of await wiring.check(store.project, store.lookup, undefined, valuesAt(walk, at))) {
        for (const h of r.hits) walking.push(`${at} s: ${r.name} into ${h.name} (${h.part}): ${h.depth_mm} mm deep over ${h.length_mm} mm at ${h.at.join(', ')}`);
        if (r.short_mm > 0.5) walking.push(`${at} s: ${r.name} is ${r.short_mm} mm too short`);
      }
    }
    // Not asserted, only written out while designing: what the leads meet with every joint at one end of its travel.
    const extremes: string[] = [];
    if (process.env.HEXAPOD_REPORT) {
      for (const end of ['min', 'max'] as const) {
        const limits = Object.fromEntries(joints(store.project).flatMap((m) => m.joint.type === 'continuous' ? [] : [[m.id, m.joint[end]]]));
        for (const r of await wiring.check(store.project, store.lookup, undefined, limits)) {
          for (const h of r.hits) extremes.push(`all joints at ${end}: ${r.name} into ${h.name} (${h.part}): ${h.depth_mm} mm deep over ${h.length_mm} mm`);
          if (r.short_mm > 0.5) extremes.push(`all joints at ${end}: ${r.name} is ${r.short_mm} mm too short`);
        }
      }
    }
    report('wiring', { ms: first, walking_ms: Date.now() - started - first, walking, extremes, reports: reports.map(({ id, name, length_mm, route_mm, short_mm, connections, hits }) => ({ id, name, length_mm, route_mm, short_mm, connections, hits })) });
    expect(reports).toHaveLength(39);
    expect(reports.flatMap((r) => r.hits.map((h) => `${r.name} into ${h.name} (${h.part}): ${h.depth_mm} mm deep over ${h.length_mm} mm at ${h.at.join(', ')}`))).toEqual([]);
    // Every wire reaches: none is pulled taut as the robot stands.
    expect(reports.filter((r) => r.short_mm > 0.5).map((r) => `${r.name} is ${r.short_mm} mm too short`)).toEqual([]);
    // Where a lead leaves its servo and where its plug sits on the driver it overlaps them: those are its connections, not clashes.
    const lead = reports.find((r) => r.name === 'L1 tibia PWM signal (power split externally)')!;
    expect(lead.connections.map((c) => c.end)).toContain('end');
    expect(walking).toEqual([]);
    // Laid once (brief 69): the window's question for the same state is answered from what the check laid, and so is the
    // same question again — the very same shapes, with the tie points the window carries a wire by.
    const asked = Date.now();
    const shapes = await wiring.shapes();
    const again = await wiring.shapes();
    expect(Date.now() - asked).toBeLessThan(first / 4);
    expect(Object.keys(shapes.wires)).toHaveLength(39);
    expect(again).toEqual(shapes);
    const shape = shapes.wires[lead.id];
    expect(shape.points.length % 3).toBe(0);
    expect(shape.pins[0]).toEqual({ at: 0, part: store.project.parts.find((p) => p.id === lead.id)!.route![0].partId });
    expect(shape.pins[shape.pins.length - 1].at).toBe(shape.points.length / 3 - 1);
  }, 180_000);

  it('lays its wires a portion at a time: a window is given the ones that are laid and asks again, a wire asked for by name goes first, a check that was overtaken lets go', async () => {
    store.adopt(project, 'test');
    // Laying that waits to be let through, one portion at a time: what a robot of hundreds of long wires is like, in small.
    const gate: (() => void)[] = [];
    const gated: ComputeApi = { ...localCompute, layWires: (job) => new Promise((done) => gate.push(() => done(localCompute.layWires(job)))) };
    const letOne = async () => {
      while (!gate.length) await new Promise((wait) => setTimeout(wait, 2));
      gate.shift()!();
    };
    const wiring = new WireService(store, solids, dataDir, gated);
    const ids = store.project.parts.filter(isRouted).map((wire) => wire.id);

    // Nothing is laid yet: the window is told so at once — it does not wait — and how many are on their way.
    const first = await wiring.shapes();
    expect(Object.keys(first.wires)).toHaveLength(0);
    expect(first.pending).toBe(39);

    // One portion through: those wires come, the rest are still pending.
    await letOne();
    let second = await wiring.shapes();
    while (!Object.keys(second.wires).length) {
      await new Promise((wait) => setTimeout(wait, 2));
      second = await wiring.shapes();
    }
    const got = Object.keys(second.wires);
    expect(got.length).toBeGreaterThan(1);
    expect(got.length).toBeLessThan(20);
    expect(second.pending).toBe(39 - got.length);
    expect(second.wires[got[0]].points.length % 3).toBe(0);

    // Asked again with what it holds: nothing is sent twice.
    const have = Object.fromEntries(got.map((id) => [id, second.wires[id].key]));
    const third = await wiring.shapes(undefined, have);
    expect([...third.same].sort()).toEqual([...got].sort());
    expect(Object.keys(third.wires)).toHaveLength(0);

    // A wire asked for by name goes ahead of the ones waiting: the last wire of the robot is checked after the portion that was out and its own.
    const named = wiring.check(store.project, store.lookup, [ids[38]]);
    await letOne();
    await letOne();
    const [report] = await named;
    expect(report.id).toBe(ids[38]);
    expect(report.hits).toEqual([]);
    expect((await wiring.shapes(undefined, have)).pending).toBeGreaterThan(15);

    // A check that a newer change has overtaken stops waiting for the rest.
    let overtaken = false;
    const check = wiring.check(store.project, store.lookup, undefined, undefined, { asker: 'diagnostics', isStale: () => overtaken });
    overtaken = true;
    await letOne();
    await expect(check).rejects.toThrow('started again with newer input');

    // What the window is waiting for is laid to the end, and the answers add up to every wire.
    let last = await wiring.shapes(undefined, have);
    while (last.pending) {
      await letOne();
      await new Promise((wait) => setTimeout(wait, 2));
      last = await wiring.shapes(undefined, have);
    }
    expect(last.same.length + Object.keys(last.wires).length).toBe(39);
    expect(last.more).toBe(0);
  }, 120_000);

  it('has a carrier board that is routed, keeps the fabrication rules and can be ordered', async () => {
    // Every carrier connection between the eight exact interfaces is copper now.
    const { rules } = pcbConfiguration(project.pcb);
    expect(ratsnest(project, lookup)).toEqual([]);
    expect(project.pcb.traces.length).toBeGreaterThan(20);
    for (const via of project.pcb.vias) expect([via.drill, via.diameter]).toEqual([rules.viaDrill, rules.viaDiameter]);
    const widths = (net: string) => project.pcb.traces.filter((t) => t.netId === project.nets.find((n) => n.name === net)!.id).map((t) => t.width);
    expect(Math.max(...widths('GND'))).toBeCloseTo(rules.powerWidth, 2);
    expect(Math.max(...widths('I2C_SDA'))).toBeCloseTo(rules.signalWidth, 2);
    // all copper stays on the board
    for (const t of project.pcb.traces) for (const [x, y] of t.points) expect(x > 0 && x < project.pcb.width && y > 0 && y < project.pcb.height).toBe(true);

    const circuit = boardCircuit(project, lookup);
    const problems = await localEda.check(circuit, project.pcb);
    report('board', { traces: project.pcb.traces.length, vias: project.pcb.vias.length, problems });
    expect(problems).toEqual([]);

    const files = await localEda.gerbers(circuit);
    expect(Object.keys(files).sort()).toEqual([
      'B_Cu.gbr', 'B_Mask.gbr', 'B_Paste.gbr', 'B_SilkScreen.gbr', 'Edge_Cuts.gbr',
      'F_Cu.gbr', 'F_Mask.gbr', 'F_Paste.gbr', 'F_SilkScreen.gbr', 'drill-L1-L2.drl', 'drill_npth.drl',
    ].sort());
    const drill = Object.entries(files).filter(([name]) => name.endsWith('.drl')).map(([, contents]) => contents).join('\n');
    expect((drill.match(/^X-?[\d.]+Y-?[\d.]+$/gm) ?? []).length).toBe(pcbPads(project, lookup).filter((pad) => pad.drill > 0).length + project.pcb.vias.length + circuit.filter((item) => item.type === 'pcb_hole').length);
    if (process.env.HEXAPOD_REPORT) for (const [name, text] of Object.entries(files)) writeFileSync(`${process.env.HEXAPOD_REPORT}.${name}`, text);
  }, 300_000);

  it('carries firmware for both computers, written from the same numbers as the model', () => {
    const files = (moduleId: string) => {
      const part = project.parts.find((p) => p.moduleId === moduleId)!;
      return Object.fromEntries(project.firmware.filter((f) => f.partId === part.id).map((f) => [f.path, f.content]));
    };
    const esp = files(ESP32);
    expect(Object.keys(esp).sort()).toEqual(['config.h', 'gait.h', 'kinematics.h', 'main.ino', 'servos.h']);
    expect(esp['config.h']).toContain('{100.0f, 62.0f, 45.0f},  // L1 front left');
    expect(esp['config.h']).toContain('{-100.0f, -62.0f, -135.0f},  // R3 rear right');
    expect(esp['config.h']).toContain('{JOINT_R3_COXA, JOINT_R3_FEMUR, JOINT_R3_TIBIA},');
    // Each joint's travel and its servo's driver and channel are no longer written into the firmware: it reads them from the
    // robot model Robot Studio generates from the design (package C4). So the model is what has to match the robot.
    const gait = project.parts.find((p) => p.moduleId === ESP32)!;
    const model = codeModel(project, lookup, gait.id);
    expect([model.joints.length, model.driven, model.commanded]).toEqual([18, 18, 18]);
    for (const joint of model.joints) {
      const [leg, segment] = joint.name.split(' ') as [string, 'coxa' | 'femur' | 'tibia'];
      expect([joint.min, joint.max]).toEqual([...TRAVEL[segment]]);
      const { side, channel } = channelOf(leg, segment);
      expect(joint.drive).toMatchObject({ via: 'channel', channel });
      expect(project.parts.find((p) => p.id === (joint.drive as { device: string }).device)!.name).toContain(side === 'L' ? 'left' : 'right');
    }
    // Its link lengths are the robot's: coxa axis to femur axis, femur axis to knee.
    expect(model.limbs.map((limb) => [limb.name, ...limb.lengths.slice(0, 2)])).toEqual(LEGS.map((leg) => [leg.id, COXA, FEMUR]));
    // Every name the firmware takes from the generated file is one the file defines.
    const made = generatedSource(project, lookup, gait.id, 'robot_model.h')!;
    const taken = [...new Set(Object.values(esp).flatMap((source) => source.match(/\b(?:JOINT|DEVICE)_[A-Z0-9_]+/g) ?? []))];
    expect(taken.length).toBe(18 + 2);
    for (const name of taken) expect(made).toContain(`#define ${name} `);
    expect(esp['main.ino'] + esp['config.h']).not.toMatch(/DRIVER_ADDRESS\[2\]|uint8_t driver, channel/);
    expect(Object.keys(files(PI)).sort()).toEqual(['main.py', 'planner.py']);
    const setup = esp['main.ino'].slice(esp['main.ino'].indexOf('void setup()'));
    expect(setup).toContain('digitalWrite(PIN_SERVO_EN, HIGH)');
    expect(setup).toContain('pinMode(PIN_SERVO_EN, OUTPUT)');
    expect(setup.indexOf('digitalWrite(PIN_SERVO_EN, HIGH)')).toBeLessThan(setup.indexOf('pinMode(PIN_SERVO_EN, OUTPUT)'));
    expect(setup.indexOf('if (standing && servos::healthy) digitalWrite(PIN_SERVO_EN, LOW)')).toBeGreaterThan(setup.indexOf('servos::begin()'));
    expect(esp['servos.h']).toContain('if (Wire.endTransmission() != 0) fault();');
    if (process.env.HEXAPOD_REPORT) {
      // the sketch as the toolchain would see it, for compiling by hand while designing
      const dir = `${process.env.HEXAPOD_REPORT}-sketch/main`;
      mkdirSync(dir, { recursive: true });
      const esp32 = project.parts.find((p) => p.moduleId === ESP32)!;
      const made = (id: string) => Object.fromEntries(generatedFiles(project, lookup, id).map((f) => [f.path, f.content]));
      for (const [path, content] of Object.entries({ ...esp, ...made(esp32.id) })) writeFileSync(join(dir, path), content);
      const pi = project.parts.find((p) => p.moduleId === PI)!;
      for (const [path, content] of Object.entries({ ...files(PI), ...made(pi.id) })) writeFileSync(join(`${process.env.HEXAPOD_REPORT}-sketch`, path), content);
    }
  });

  it('can move every joint through its whole travel without jamming', async () => {
    const sweep = new JointSweepAnalyzer(interference);
    const reports = await sweep.sweep(project, lookup);
    report('travel', reports);
    expect(reports.filter((r) => r.collisions.length).map((r) => `${r.name}: ${r.collisions.map((c) => `${c.value}° ${c.hit.a}×${c.hit.b} ${c.hit.volume_mm3}`).join(', ')}`)).toEqual([]);
  }, 1_800_000);

  it('wears a cover that limits nothing: legs raised, swung and folded together never touch it', async () => {
    const cover = new Set(project.parts.filter((p) => p.moduleId === PART.cover || p.moduleId === PART.coverLine).map((p) => p.id));
    expect(cover.size).toBe(2);
    expect(groupCounts(project, lookup).cover).toBe(2);
    // As in the travel test, screws and nuts ride inside the parts they hold and are left out.
    const solid = project.parts.flatMap((part) => {
      const def = lookup(part.moduleId);
      return def && !part.route && def.category !== 'fastener' ? [{ part, def }] : [];
    });
    // The travel test above moves one joint at a time. A knee comes nearest the cover with its femur up and its hip
    // turned, so here every leg does that at once, with its lower leg folded each way.
    const touched: string[] = [];
    for (const femur of [TRAVEL.femur[1] / 2, TRAVEL.femur[1]]) {
      for (const coxa of [TRAVEL.coxa[0], 0, TRAVEL.coxa[1]]) {
        for (const tibia of [TRAVEL.tibia[0], 0, TRAVEL.tibia[1]]) {
          const values = Object.fromEntries(joints(project).map((m) => [m.id, m.joint.name.endsWith('coxa') ? coxa : m.joint.name.endsWith('femur') ? femur : tibia]));
          const poses = poseAt(project, lookup, values);
          const placed = solid.map(({ part, def }) => ({ id: part.id, def, pose: poses.get(part.id)! }));
          // Only what a cover part shares with something else: in poses like these the legs may well meet each other.
          const { hits } = await interference.check(placed, never, (a, b) => cover.has(a) !== cover.has(b));
          for (const hit of hits) touched.push(`femur ${femur}°, coxa ${coxa}°, tibia ${tibia}°: ${hit.a}×${hit.b} ${hit.volume_mm3} mm³`);
        }
      }
    }
    report('cover', touched);
    expect(touched).toEqual([]);
  }, 600_000);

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
    // The model the app simulates: the parts made here collide as the kernel's hulls of their solids (package L2).
    const physics = new PhysicsAnalyzer(localDrive, new PhysicsShapes(solids));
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
    const model = buildMjcf(atRest(project, lookup), lookup, await new PhysicsShapes(solids).of(project, lookup));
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
    expect(count(ESP32)).toBe(1); expect(count(PI)).toBe(1);
    expect(count('driver.adafruit.pca9685-815-revc')).toBe(2);
    expect(count('sensor.adafruit.mpu6050-3886')).toBe(1);
    expect(count('power.pololu.d24v50f5-2851')).toBe(1);
    expect(count('connector.phoenix.mkds-1715721')).toBe(1);
    expect(count('passive.vishay.mrs25-1k')).toBe(1);
    expect(count('comms.antenna.taoglas-fxp73-ufl')).toBe(1);
    expect(bom.filter((l) => l.sourcing === 'make').map((l) => l.name).sort()).toEqual(
      ['Bottom plate', 'Camera mast', 'Controller carrier (PCB)', 'Cover line', 'Coxa bracket', 'Femur frame (bearing side)', 'Femur plate (drive side)', 'Foot', 'Tibia', 'Top cover', 'Top plate'].sort(),
    );
    const mass = totalMass(bom);
    expect(mass).toBeGreaterThan(2000);
    expect(mass).toBeLessThan(2600);
  });

  it('has its board in the robot as the module its PCB makes, every placed component seated on it (brief 181)', () => {
    const carrier = storedBoardModule(project, 'PCB1')!, part = boardPart(project, 'PCB1')!;
    expect(carrier.board!.id).toBe('PCB1');
    expect(carrier.solid!.derived).toBeDefined();
    expect(staleBoards(project, lookup)).toEqual([]);
    // Four chassis holes with three mounting points each, and a site for each of the twelve placed components.
    const placed = Object.keys(project.pcb.placements);
    expect(placed).toHaveLength(12);
    expect(carrier.ports!.map((port) => port.id).filter((id) => id.startsWith('hole_'))).toHaveLength(12);
    expect(carrier.ports!.filter((port) => port.id.startsWith('site_')).map((port) => port.id).sort()).toEqual(placed.map((id) => `site_${id}`).sort());
    // Each is held on its site: it goes where the board goes.
    for (const id of placed) expect(project.mates.find((mate) => mate.b.partId === id), id).toMatchObject({ a: { partId: part.id, portId: `site_${id}` }, b: { portId: 'seat' } });
    // The drills of the solid are the PCB's: the chassis holes and every drilled pad and unplated hole of what is placed.
    const drills = carrier.solid!.features.filter((feature) => feature.op === 'hole');
    const wanted = new Set([...pcbConfiguration(project.pcb).holes.map((hole) => `${hole.at[0]},${hole.at[1]}`), ...pcbPads(project, lookup).filter((pad) => pad.drill > 0).map((pad) => `${pad.x},${pad.y}`)]);
    expect(drills.length).toBeGreaterThanOrEqual(wanted.size);
    // A component moved on the PCB moves in the robot when the board is synced, and only then.
    const esp = project.parts.find((item) => item.name.startsWith('Gait controller'))!, at = project.pcb.placements[esp.id];
    // Its placement is free (brief 184).
    const unlocked = project;
    expect(staleBoards(unlocked, makeLookup(unlocked, store.libraryLookup))).toEqual([]);
    const moved = applyCommand(unlocked, { type: 'pcb.place', partId: esp.id, x: at.x + 2, y: at.y, rotation: at.rotation }, store.libraryLookup).project;
    expect(moved.parts.find((item) => item.id === esp.id)!.position).toEqual(esp.position);
    expect(staleBoards(moved, makeLookup(moved, store.libraryLookup))).toEqual(['PCB1']);
    const synced = applyCommand(moved, { type: 'board.sync' }, store.libraryLookup).project;
    expect(synced.parts.find((item) => item.id === esp.id)!.position).toEqual([esp.position[0] + 2, esp.position[1], esp.position[2]]);
  });

  it('has a manufacturing drawing for every made part, each tolerance on a feature that is there', async () => {
    // Drawings are asked for through the store, so the robot has to be the one that is open in it.
    store.adopt(project, 'test');
    const drawings = new DrawingService(store, localKernel, solids);
    const made = drawings.madeParts();
    expect(made.map((m) => m.id).sort()).toEqual(Object.values(PART).sort());
    // Its board is no made part of the sample's: it is the module its PCB makes (brief 181), ordered from a board house.
    const carrier = storedBoardModule(project, 'PCB1')!;
    expect(carrier.manufacturing).toMatchObject({ process: 'pcb' });
    expect(carrier.manufacturing!.tolerance).toBeUndefined();
    for (const def of made) {
      const { sheet, data } = await drawings.drawing(def.id);
      expect(def.manufacturing, def.name).toMatchObject({ tolerance: expect.stringMatching(/^[fmcv]$/), revision: 'A' });
      // Nothing the sheet could not show or apply: every view was drawn, every tolerance found its hole.
      expect(data.warnings, def.name).toEqual([]);
      expect(data.title, def.name).toMatchObject({ title: def.name, number: def.id, project: 'Hexapod H1', tolerance: `ISO 2768-${def.manufacturing!.tolerance}` });
      expect(sheet.marks.filter((m) => 'stroke' in m && m.stroke === 'visible').length, def.name).toBeGreaterThan(10);
      expect(sheet.marks.some((m) => m.kind === 'text' && m.text === 'A–A'), def.name).toBe(true);
      // Set HEXAPOD_REPORT to get the sheets written out, to look at.
      if (process.env.HEXAPOD_REPORT) for (const format of ['svg', 'pdf'] as const) await drawings.export(def.id, format, `${process.env.HEXAPOD_REPORT}.${def.id}.${format}`);
    }
    expect(await new ToleranceAnalyzer(drawings).analyze(project, lookup, never)).toEqual([]);

    // What the drawings say where it matters: the bearing seats are asked undersize, the screw holes as ISO 273 has them.
    const holes = async (id: string) => (await drawings.drawing(id)).data.holes;
    const bracket = await holes(PART.bracket);
    expect(bracket.find((h) => h.diameter === 8)).toMatchObject({ kind: 'hole', through: true, basis: 'limits', limits: { upper: -0.05, lower: -0.15 } });
    expect(bracket.filter((h) => h.diameter === 3.4).map((h) => [h.basis, h.limits])).toEqual([['H13', { upper: 0.18, lower: 0 }], ['H13', { upper: 0.18, lower: 0 }]]);
    expect((await holes(PART.femurFrame)).find((h) => h.diameter === 8)!.places).toHaveLength(2);

    // Every made part says how it is made, step by step (brief 137) — and the bearings of the femur are pressed into the seats its drawing tags.
    for (const def of made) expect(def.manufacturing!.steps?.[0], def.name).toMatchObject({ op: 'print' });
    // … and every printed part says which of its faces lies on the bed, as a number a slicer takes (brief 174).
    for (const def of made) expect(def.manufacturing!.print?.down, def.name).toMatch(/^[+-][xyz]$/);
    expect(lookup(PART.bracket)!.manufacturing!.print).toEqual({ down: '+y', layer_mm: 0.2, walls: 4, infill: 0.4, pattern: 'gyroid', supports: 'everywhere' });
    const femur = (await drawings.drawing(PART.femurFrame)).data;
    expect(femur.route.map((r) => [r.step, r.op, r.holes])).toEqual([[1, 'print', []], [2, 'insert', [femur.holes.find((h) => h.diameter === 8)!.tag]]]);
    expect(femur.holes.find((h) => h.diameter === 8)).toMatchObject({ made_by: { step: 2, op: 'insert' }, callout: expect.stringContaining('· press in · press fit for F693ZZ') });
    expect(makingIssues(project, lookup)).toEqual([]);
    // … and asks nothing of the printer that a printer cannot do (brief 174): no thread tapped into the plastic, no fit left as printed.
    expect(processIssues(project, lookup)).toEqual([]);
    const plate = (await drawings.drawing(PART.topPlate)).data;
    expect(plate.scale).toBe('1:2');
    // 24 servo screws, 8 frame posts, 4 board posts and 2 for the camera mast; a lead hole beside every coxa servo.
    expect(plate.holes.map((h) => [h.diameter, h.places.length, h.through, h.basis])).toEqual([[3.4, 38, true, 'H13'], [9, 6, true, 'ISO 2768-c']]);
    expect(plate.dimensions.map((d) => [d.what, d.value, d.limits?.upper])).toEqual([['width', 242, 1.2], ['height', 212, 1.2], ['depth', 4, 0.3]]);
  }, 300_000);

  it('has everything it takes to build it: every made part as a file, a board to order, a cut list, both computers', () => {
    const plan = buildPlan(project, lookup);
    report('build', plan);
    expect(plan.make.flatMap((g) => g.items).filter((i) => !i.formats.length)).toEqual([]);
    expect(plan.make[0]).toMatchObject({ shop: '3d-print', process: '3d-print', material: 'PETG' });
    // Its one board is ready to order, and both computers sit on it.
    expect(plan.boards).toHaveLength(1);
    expect(boardPhases(plan.boards[0], []).order.state).toBe('ready');
    expect(plan.controllers).toEqual([]);
    // What is soldered on is told by how: its modules sit on headers. Its four test pads cover its rails as far as it has them.
    expect(plan.boards[0].parts.every((l) => l.quantity > 0 && l.refs.length === l.quantity)).toBe(true);
    expect(plan.boards[0].testPoints.map((t) => t.net).sort()).toEqual(['+3V3', '+5V', 'GND', 'VBAT']);
    // How it goes together is written, every piece that is not a fastener or a wire fitted in one step (brief 174).
    expect(stepStatus('assemble', plan, [], null).state).toBe('ready');
    expect(plan.assembly.steps).toHaveLength(12);
    expect(unfitted(project, lookup).map((p) => `${p.id} ${p.name}`)).toEqual([]);
    // The six legs are built alike: one stage each for their coxas, femurs and tibias, then the legs, then the robot.
    expect(plan.assembly.stages.filter((s) => s.count === 6).map((s) => s.title)).toEqual(['Coxa', 'Femur', 'Tibia', 'Leg L1 (front left) … Leg R3 (rear right)']);
    expect(plan.assembly.stages[plan.assembly.stages.length - 1]).toMatchObject({ id: 'robot' });
    expect(plan.apps.map((g) => [g.platform, g.apps.map((e) => e.id)])).toEqual([['desktop', [REMOTE]]]);
    expect(plan.wires.reduce((n, w) => n + w.lengths_mm.length, 0)).toBe(project.parts.filter((p) => isRouted(p)).length);
    expect(plan.wires.every((w) => w.lengths_mm.every((l) => l > 50))).toBe(true);
    expect(plan.boards[0].controllers.map((p) => [p.partId, p.route, p.uploader])).toEqual([
      ['U1', 'built-in', 'esptool'],
      ['U2', 'copy', undefined],
    ]);
  });

  it('brings a remote control made for it: an app for the gait controller that sends the lines its firmware reads', async () => {
    const esp32 = project.parts.find((p) => p.moduleId === ESP32)!;
    const remote = project.extensions!.find((e) => e.id === REMOTE)!;
    expect(remote).toMatchObject({ title: 'Remote control', icon: 'gamepad', partId: esp32.id, files: ['remote.py'] });
    expect(remote.actions.map((a) => [a.id, actionCommand(a)])).toEqual([['open', 'python remote.py'], ['check', 'python remote.py --check']]);
    // Its one file is the one the project names, and speaks the firmware's own protocol: its port, its two commands.
    const files = hexapodFiles();
    expect(Object.keys(files)).toEqual(['extensions/remote/remote.py']);
    const script = files['extensions/remote/remote.py'];
    const main = project.firmware.find((f) => f.partId === esp32.id && f.path === 'main.ino')!.content;
    expect(main).toContain(`const uint16_t UDP_PORT = ${/HOST, PORT = "[\d.]+", (\d+)/.exec(script)![1]};`);
    expect(main).toContain("if (text[0] == 'V')");
    expect(main).toContain("else if (text[0] == 'S')");

    // Run for real where there is a Python: what it says it sends, and what it sends as keys are held and let go — with no window and no network.
    const python = (await findInterpreters())[0]?.path;
    if (!python) return;
    const dir = join(dataDir, 'remote-check');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'remote.py'), script);
    writeFileSync(
      join(dir, 'drive.py'),
      ['import remote', 'sent = []', 'class Link:', '    def sendto(self, data, to): sent.append(data.decode())', 'r = remote.Remote(Link())', 'r.tick()', "r.press('w'); r.press('q'); r.press('x'); r.tick()", "r.release('q'); r.tick()", "r.release('w'); r.tick(); r.tick()", 'print(repr(sent))'].join('\n'),
    );
    const run = (...args: string[]) => spawnSync(python, args, { cwd: dir, encoding: 'utf8', windowsHide: true });
    const check = run('remote.py', '--check');
    expect(check.status, check.stderr).toBe(0);
    expect(check.stdout).toMatch(/W\s+Forward\s+V 60 0 0/);
    expect(check.stdout).toMatch(/Space\s+Stop\s+S/);
    const drive = run('drive.py');
    expect(drive.status, drive.stderr).toBe(0);
    // Speeds add up while keys are held; one stop when the last is let go; a key it does not know does nothing.
    expect(drive.stdout.trim()).toBe(String.raw`['V 60 0 20\n', 'V 60 0 0\n', 'S\n']`);
  }, 60_000);
});
