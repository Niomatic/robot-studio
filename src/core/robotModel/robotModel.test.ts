import { describe, expect, it } from 'vitest';
import { buildMjcf, excluding, withExcludes } from '../mjcf';
import { applyCommand } from '../commands';
import { rpy, writeUrdf } from '../urdf';
import type { ModuleDef } from '../types';
import { buildRobotModel, convexHull, partMass, stlBytes } from '.';
import { footShape } from './collision';
import { combine } from './inertia';
import { buildLegRobot } from '../testing/legRobot';

const def = (primitives: ModuleDef['geometry']['primitives'], mass_g = 1000): ModuleDef => ({ id: 't', name: 't', domain: 'mechanical', category: 'structure', specs: {}, mass_g, geometry: { primitives } });
const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol * Math.max(1, Math.abs(b)));

describe('mass and inertia of a part', () => {
  it('is a box’s own, scaled to the part’s mass', () => {
    const m = partMass(def([{ shape: { type: 'box', size: [60, 40, 10] }, position: [5, 0, 0] }], 2000))!;
    expect(m.mass).toBe(2);
    expect(m.com).toEqual([5, 0, 0]);
    close(m.inertia[0], (2 * (40 ** 2 + 10 ** 2)) / 12);
    close(m.inertia[2], (2 * (60 ** 2 + 40 ** 2)) / 12);
    expect(m.inertia.slice(3)).toEqual([0, 0, 0]);
  });

  it('turns a tensor with its shape: a bar along the X = Y diagonal has a product of inertia', () => {
    const m = partMass(def([{ shape: { type: 'box', size: [100, 2, 2] }, rotation: [0, 0, 45] }], 1000))!;
    const [long, short] = [(100 ** 2 + 2 ** 2) / 12, (2 ** 2 + 2 ** 2) / 12];
    close(m.inertia[0], (long + short) / 2, 1e-4);
    close(m.inertia[3], -(long - short) / 2, 1e-4);
  });

  it('measures an extruded outline with a hole as the solid it is', () => {
    // A 40 × 20 plate, 10 high, with a Ø10 hole 10 mm right of its middle: the centre moves left, away from the hole.
    const m = partMass(def([{ shape: { type: 'extrude', points: [[-20, -10], [20, -10], [20, 10], [-20, 10]], height: 10, circles: [[10, 0, 5]] } }]))!;
    const [plate, hole] = [800, Math.PI * 25];
    close(m.com[0], (-hole * 10) / (plate - hole));
    expect(m.com[1]).toBeCloseTo(0, 9);
    // Izz of the plate less the hole's (its own and its offset), about the new centre, for the part's 1 kg.
    const rho = 1 / ((plate - hole) * 10);
    const izz = rho * 10 * ((plate * (40 ** 2 + 20 ** 2)) / 12 - (hole * 25 / 2 + hole * 100)) - 1 * m.com[0] ** 2;
    close(m.inertia[2], izz, 1e-9);
  });

  it('uses the kernel’s measurement of a made part, at its own density', () => {
    const made = { ...def([], 500), solid: { features: [], derived: { hash: 'h', bounds: { min: [0, 0, 0], max: [1, 1, 1] }, volume_mm3: 1000, centerOfMass: [1, 2, 3], inertia: [100, 200, 300, 0, 0, 0], triangles: 12 } } } as ModuleDef;
    const m = partMass(made)!;
    expect(m.com).toEqual([1, 2, 3]);
    // kg·mm²: unit-density mm⁵ × 0.5 kg / 1000 mm³.
    expect(m.inertia.slice(0, 3)).toEqual([0.05, 0.1, 0.15]);
  });

  it('puts masses together about their common centre', () => {
    const both = combine([{ mass: 1, com: [-10, 0, 0], inertia: [0, 0, 0, 0, 0, 0] }, { mass: 1, com: [10, 0, 0], inertia: [0, 0, 0, 0, 0, 0] }]);
    expect(both.com).toEqual([0, 0, 0]);
    expect(both.inertia).toEqual([0, 200, 200, 0, 0, 0]);
  });
});

describe('collision shapes', () => {
  it('makes a hull of the furthest points of a cloud, never outside it', () => {
    const points: number[] = [];
    for (let i = 0; i < 2000; i++) {
      const [u, v] = [Math.random() * Math.PI * 2, Math.acos(2 * Math.random() - 1)];
      points.push(10 * Math.sin(v) * Math.cos(u), 10 * Math.sin(v) * Math.sin(u), 10 * Math.cos(v));
    }
    const hull = convexHull(points)!;
    expect(hull.positions.length / 3).toBeLessThanOrEqual(98);
    expect(hull.positions.length / 3).toBeGreaterThan(40);
    for (let i = 0; i < hull.positions.length; i += 3) expect(Math.hypot(hull.positions[i], hull.positions[i + 1], hull.positions[i + 2])).toBeLessThanOrEqual(10 + 1e-5);
    // A box's hull is the box: its eight corners.
    const box = convexHull([-1, -2, -3, 1, -2, -3, -1, 2, -3, 1, 2, -3, -1, -2, 3, 1, -2, 3, -1, 2, 3, 1, 2, 3, 0, 0, 0])!;
    expect(box.positions.length / 3).toBe(8);
    expect(box.indices.length / 3).toBe(12);
    expect(stlBytes({ vertices: box.positions, indices: box.indices }).length).toBe(84 + 12 * 50);
    // Nothing thin collides.
    expect(convexHull([0, 0, 0, 10, 0, 0, 0, 10, 0, 10, 10, 0, 5, 5, 0.01])).toBeNull();
  });

  it('rounds a foot: a sphere where its sole rests, a capsule along a long sole', () => {
    const ball = footShape({ min: [-8, -8, -8], max: [8, 8, 5] }, 2, -1);
    expect(ball.shape).toEqual({ type: 'sphere', radius: 8 });
    expect(ball.pos).toEqual([0, 0, 0]);
    const sole = footShape({ min: [-40, -10, 0], max: [40, 10, 30] }, 2, -1);
    expect(sole.shape).toEqual({ type: 'capsule', radius: 10, half: 30 });
    expect(sole.pos).toEqual([0, 0, 10]);
  });
});

describe('the robot description', () => {
  it('hangs bodies on their joints with the mass of their parts, and keeps a joint’s two sides apart', () => {
    const { project, lookup, ids } = buildLegRobot();
    const model = buildRobotModel(project, lookup);
    expect(model.bodies.map((b) => b.parent)).toEqual([null, model.bodies[0].name, model.bodies[1].name]);
    expect(model.joints.map((j) => j.name)).toEqual(['hip', 'knee']);
    [2, 0.1, 0.102].forEach((kg, i) => close(model.bodies[i].inertial.mass, kg));
    expect(model.mass_kg).toBe(2.202);
    // The knee sits on top of the post, 60 mm up; its axis is the post's knee port's.
    expect(model.bodies[2].pos.map((v) => Math.round(v * 1000))).toEqual([0, 0, 40]);
    expect(model.joints[1].axis).toEqual([0, 1, 0]);
    expect(model.joints[1].actuator).toEqual({ part: ids.post, stall: 3, speed: (300 * Math.PI) / 180 });
    expect(model.joints[1].upper).toBeCloseTo((120 * Math.PI) / 180, 6);
    expect(model.exclude).toEqual(model.joints.map((j) => [j.parent, j.child]));
    // The pin is in the limb's body: its mass counts there, it collides as nothing.
    expect(model.bodyOf[ids.pin]).toBe(model.bodies[2].name);
    expect(model.bodies[2].collisions.map((c) => c.part)).toEqual([ids.limb]);
    expect(model.notes.some((n) => /fasteners add their mass/.test(n))).toBe(true);
  });

  it('writes MJCF with self-contact and its exclusions, and URDF with the same links, joints and masses', () => {
    const { project, lookup } = buildLegRobot();
    const model = buildRobotModel(project, lookup);
    const mjcf = buildMjcf(project, lookup);
    expect(mjcf.xml).toContain('<geom contype="1" conaffinity="1"');
    expect(mjcf.xml.match(/<exclude /g)).toHaveLength(2);
    expect(mjcf.selfContact).toBe(true);
    const more = withExcludes(mjcf, [[model.bodies[0].name, model.bodies[2].name]]);
    expect(more.xml.match(/<exclude /g)).toHaveLength(3);
    expect(more.notes.at(-1)).toMatch(/1 pairs of bodies overlap as built/);
    expect(excluding(model, [[model.bodies[0].name, model.bodies[2].name]]).exclude).toHaveLength(3);
    const urdf = writeUrdf(model);
    expect(urdf.urdf.match(/<link /g)).toHaveLength(3);
    expect(urdf.urdf.match(/<joint name="[^"]+" type="revolute">/g)).toHaveLength(2);
    expect([...urdf.urdf.matchAll(/<mass value="([^"]+)"/g)].map((m) => Number(m[1]))).toEqual([2, 0.1, 0.102]);
    expect(urdf.urdf).toContain('effort="3" velocity="5.235988"');
  });

  it('exports a continuous hinge and the DC motor’s speed and torque limits', () => {
    const { project, lookup, ids } = buildLegRobot();
    const updated = applyCommand(project, { type: 'joint.define', mateId: ids.hip, joint: { type: 'continuous' } }, lookup).project;
    const motorLookup: typeof lookup = (id) => {
      const part = lookup(id);
      return id === 'test.post' && part ? { ...part, specs: { stall_torque_kgcm: 2, no_load_rpm: 60 } } : part;
    };
    const model = buildRobotModel(updated, motorLookup);
    const [hinge] = model.joints;
    expect(hinge).toMatchObject({ type: 'continuous', actuator: { stall: 0.196133, speed: 2 * Math.PI } });
    const mjcf = buildMjcf(updated, motorLookup);
    expect(mjcf.joints[0]).toMatchObject({ velocity: true, slide: false, stall_Nm: 0.196133 });
    expect(mjcf.xml).toContain(`name="${hinge.mj}" type="hinge" axis="0 0 1" limited="false"`);
    expect(mjcf.xml).toContain(`<velocity name="${hinge.mj}"`);
    const urdf = writeUrdf(model);
    const beginning = urdf.urdf.indexOf(`<joint name="${hinge.mj}" type="continuous">`);
    expect(beginning).toBeGreaterThan(-1);
    const jointXml = urdf.urdf.slice(beginning, urdf.urdf.indexOf('</joint>', beginning));
    expect(jointXml).toContain('<limit effort="0.196133" velocity="6.283185"/>');
    expect(jointXml).not.toContain('lower=');
  });

  it('turns a quaternion into URDF’s roll, pitch and yaw', () => {
    const [r, p, y] = rpy([Math.cos(Math.PI / 8), 0, 0, Math.sin(Math.PI / 8)]);
    expect([r, p]).toEqual([0, 0]);
    close(y, Math.PI / 4);
    const [r2, p2, y2] = rpy([Math.cos(Math.PI / 6), Math.sin(Math.PI / 6), 0, 0]);
    close(r2, Math.PI / 3);
    expect([p2, y2]).toEqual([0, 0]);
  });
});
