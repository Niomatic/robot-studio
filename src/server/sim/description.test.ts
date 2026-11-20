import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { atRest } from '@core/drive';
import { buildMjcf, excluding, withExcludes, writeMjcf } from '@core/mjcf';
import { buildRobotModel, type ModelShapes, type RobotModel } from '@core/robotModel';
import { buildLegRobot } from '@core/testing/legRobot';
import { writeUrdf } from '@core/urdf';
import type { ModuleLookup, Project } from '@core/types';
import { localKernel } from '../kernel/Kernel';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { PhysicsShapes } from './PhysicsShapes';
import { openDrive, overlapsAsBuilt } from './SimEngine';

/* MuJoCo's handles are untyped here, as in SimEngine. */
type Mujoco = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * The robot description (package L2) in the physics engine: parts that meet push against each other, a held part is found
 * whatever it collides as, and the URDF says the same robot as the MJCF — read back by a second reader, MuJoCo's own URDF
 * import.
 */

let dir: string;
let h1: { project: Project; lookup: ModuleLookup; model: RobotModel; shapes: ModelShapes };

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'robot-studio-description-'));
  const store = new ProjectStore(dir);
  store.openCopy(join(process.cwd(), 'samples', 'hexapod'), 'description-test');
  const solids = new SolidService(store, localKernel, dir);
  const { project, lookup } = store;
  const shapes = await new PhysicsShapes(solids).of(project, lookup, { visuals: true });
  h1 = { project, lookup, model: buildRobotModel(project, lookup, shapes), shapes };
}, 240_000);

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const load = async (): Promise<Mujoco> => (await import('@mujoco/mujoco')).default();

/** Drives the knee towards `degrees` for two seconds and says where it got to. */
async function kneeAfter(mjcf: ReturnType<typeof buildMjcf>, knee: string, degrees: number): Promise<number> {
  const drive = await openDrive(mjcf);
  try {
    let frame = drive.advance(0, {});
    for (let t = 0; t < 2; t += 0.02) frame = drive.advance(0.02, { [knee]: degrees });
    return frame.joints[knee];
  } finally {
    drive.close();
  }
}

describe('the physics model (package L2)', () => {
  it('stops a leg driven into the body: parts no longer pass through each other', async () => {
    const { project, lookup, ids } = buildLegRobot();
    const mjcf = buildMjcf(project, lookup);
    // The limb is 120 mm long on a knee 40 mm above the slab's top: it meets the slab when it has turned some 17°.
    const stopped = await kneeAfter(mjcf, ids.knee, 90);
    expect(stopped).toBeGreaterThan(10);
    expect(stopped).toBeLessThan(25);
    // With the slab and the limb kept apart — what the old model did with every pair — it swings on through.
    const model = buildRobotModel(project, lookup);
    const through = await kneeAfter(withExcludes(mjcf, [[model.bodies[0].name, model.bodies[2].name]]), ids.knee, 90);
    expect(through).toBeGreaterThan(80);
  });

  it('finds the body of a held part that collides as nothing (a fastener)', async () => {
    const { project, lookup, ids } = buildLegRobot();
    const drive = await openDrive(buildMjcf(project, lookup));
    try {
      const pin = project.parts.find((p) => p.id === ids.pin)!;
      let frame = drive.advance(0, {});
      for (let t = 0; t < 1; t += 0.02) frame = drive.advance(0.02, {}, { part: ids.pin, point: pin.position, target: [pin.position[0], pin.position[1], pin.position[2] + 150] });
      expect(frame.grab).toBeDefined();
      expect(frame.grab!.force).toBeGreaterThan(0);
    } finally {
      drive.close();
    }
  });

  it('builds H1 with no two bodies overlapping as built, its feet rounded, its fasteners carried', async () => {
    const { model } = h1;
    expect(model.bodies).toHaveLength(19);
    expect(model.joints).toHaveLength(18);
    expect(await overlapsAsBuilt(buildMjcf(atRest(h1.project, h1.lookup), h1.lookup, { hulls: h1.shapes.hulls }))).toEqual([]);
    // As boxes — what a part made here collides as without its hull — the top plate would swallow the femur horns.
    expect((await overlapsAsBuilt(buildMjcf(h1.project, h1.lookup))).length).toBeGreaterThan(0);
    const feet = model.bodies.flatMap((b) => b.collisions.filter((c) => c.source === 'foot'));
    expect(feet).toHaveLength(6);
    for (const foot of feet) expect(foot.shape).toEqual({ type: 'sphere', radius: 0.008 });
    // Every made part collides as the hull of its solid.
    expect(model.bodies.flatMap((b) => b.collisions).filter((c) => c.source === 'box')).toEqual([]);
    expect(model.bodies.reduce((n, b) => n + b.inertial.mass, 0)).toBeCloseTo(model.mass_kg, 2);
  });

  it('writes URDF that MuJoCo’s own URDF import reads as the same robot: bodies, joints and mass', async () => {
    const { model } = h1;
    const urdf = writeUrdf(model);
    const mujoco = await load();
    const vfs = new mujoco.MjVFS();
    // The reader's own settings: keep the root link a body of its own, and keep the looks.
    const text = urdf.urdf.replace(/(<robot [^>]*>)/, '$1\n  <mujoco><compiler fusestatic="false" discardvisual="false" balanceinertia="true"/></mujoco>');
    try {
      for (const [path, bytes] of Object.entries(urdf.files)) vfs.addBuffer(path, bytes);
      const read = mujoco.MjModel.from_xml_string(text, vfs);
      try {
        expect(read.nbody - 1).toBe(model.bodies.length);
        expect(read.njnt).toBe(model.joints.length);
        const mass = Array.from(read.body_mass as ArrayLike<number>).reduce((n, m) => n + m, 0);
        expect(mass).toBeCloseTo(model.bodies.reduce((n, b) => n + b.inertial.mass, 0), 6);
        expect(read.nmesh).toBe(Object.keys(urdf.files).length);
        // The joints' travel, as the MJCF has it.
        const ranges = Array.from(read.jnt_range as ArrayLike<number>);
        model.joints.forEach((j, i) => {
          expect(ranges[i * 2]).toBeCloseTo(j.lower, 5);
          expect(ranges[i * 2 + 1]).toBeCloseTo(j.upper, 5);
        });
      } finally {
        read.delete();
      }
    } finally {
      vfs.delete();
    }
  });

  it('writes MJCF with its meshes in a folder that MuJoCo reads back', async () => {
    const mjcf = writeMjcf(excluding(h1.model, []), { meshdir: 'meshes' });
    const mujoco = await load();
    const vfs = new mujoco.MjVFS();
    try {
      for (const [name, bytes] of Object.entries(mjcf.files ?? {})) vfs.addBuffer(`meshes/${name}`, bytes);
      const read = mujoco.MjModel.from_xml_string(mjcf.xml, vfs);
      try {
        expect(read.nbody - 1).toBe(h1.model.bodies.length);
        expect(read.njnt).toBe(h1.model.joints.length + 1);
        expect(read.ngeom).toBe(1 + h1.model.bodies.reduce((n, b) => n + b.collisions.length + b.visuals.length, 0));
      } finally {
        read.delete();
      }
    } finally {
      vfs.delete();
    }
  });
});
