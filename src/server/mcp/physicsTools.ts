import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { z } from 'zod';
import { atRest } from '@core/drive';
import { resolveDriveBase } from '@core/drivebase';
import { writeMjcf } from '@core/mjcf';
import { motionDuration, motionOf, valuesAt } from '@core/motion';
import { buildRobotModel } from '@core/robotModel';
import { writeUrdf } from '@core/urdf';
import type { McpContext, ToolRegistrar } from '../mcp';
import { newFolder } from '../package/locate';
import { PhysicsShapes } from '../sim/PhysicsShapes';
import { settled } from '../sim/robotDescription';
import { simulateMotion } from '../sim/SimEngine';
import { settleWithin } from './settle';

/** What the physics model is, in a sentence every physics tool's description shares. */
const MODEL =
  'The model: each group of parts rigidly mated together is one body with the mass, centre of mass and inertia of its parts (the CAD kernel\'s measurement for a part made here); parts touch the ground and each other — a catalogue part as its own boxes, cylinders and spheres, a part made here as the convex hull of its solid, a foot as a rounded shape — except the two sides of a joint and bodies that already overlap as built; fasteners and wires add their mass but collide as nothing; bounded joints use ideal position servos, and driven continuous joints use speed actuators limited by the motor\'s published or catalogued stall torque and no-load speed.';


const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';

/** MCP tools for the physics of the robot: simulating it and handing its model to other simulators. */
export function registerPhysicsTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store } = ctx;
  const shapes = ctx.physicsShapes ?? new PhysicsShapes(ctx.solids);
  /** Exports still running, by format and folder: a call after a pending answer waits for its own. */
  const exporting = new Map<string, Promise<unknown>>();
  const finish = async (key: string, work: Promise<unknown>) => {
    try {
      const answer = await settleWithin(work, 'Writing the robot description', 'export_robot_description again with the same format and folder');
      if (!(answer as { pending?: boolean }).pending) exporting.delete(key);
      return answer;
    } catch (e) {
      exporting.delete(key);
      throw e;
    }
  };

  tool(
    'simulate_stand',
    {
      description: `Stand the robot up in the physics engine (MuJoCo) in the pose it is in now, under gravity, every driven joint holding its position: does it stay up (how far the body sinks and tips), and what torque does each joint need compared with the stall torque of its servo (load_pct). Returns ideal readings from declared simulation sensors, keyed by sensor id, in SI units. Joint encoder positions use the model pose as zero. ${MODEL} Pose the robot with move_joints first to test another stance.`,
      input: { seconds: z.number().min(0.2).max(10).optional().describe('Simulated time, default 2 s') },
    },
    (a) => ctx.physics.stand(store.project, store.lookup, a.seconds),
  );

  tool(
    'simulate_motion',
    {
      description: `Play a motion through the physics engine (MuJoCo): the robot stands on the ground as it is built, its servos follow the motion, and gravity, friction, contact and the strength of the servos decide what happens. Returns how far the body went (forward_mm, left_mm, turned_deg), the most it leaned, the hardest any servo had to work (percent of its stall torque) and whether it fell. A motion that repeats is played again and again for the time given. Nothing in the project changes. ${MODEL}`,
      input: { motion: z.string().describe('Motion id or name'), seconds: z.number().min(0.2).max(30).optional().describe('Simulated time, default 4 s') },
    },
    async (a) => {
      const motion = motionOf(store.project, a.motion);
      const length = motionDuration(motion);
      if (length <= 0) throw new Error(`Motion ${motion.name} has no length yet: it needs keyframes at two different times.`);
      const model = await ctx.physics.mjcf(atRest(store.project, store.lookup), store.lookup);
      return simulateMotion(model, (t) => valuesAt(motion, motion.loop ? t % length : Math.min(t, length)), a.seconds ?? 4);
    },
  );

  tool(
    'export_mjcf',
    {
      description: `Write the robot as a MuJoCo model (MJCF XML) as the engine simulates it, its collision meshes (binary STL) in a folder beside it: bodies from the parts rigidly mated together, hinges and slides from the joints and their modeled actuators. ${MODEL} NVIDIA Isaac Sim and Newton import MJCF. For a model with the parts' looks, or for URDF, use export_robot_description. Returns the file path.`,
    },
    async () => {
      const { project, lookup } = store;
      const base = project.driveBase?.kind === 'mecanum' ? resolveDriveBase(project, lookup) : undefined;
      const built = buildRobotModel(project, lookup, await shapes.of(project, lookup));
      const meshdir = `${slug(project.name)}-meshes`;
      const model = writeMjcf(await settled(built, base), { meshdir, base });
      const file = join(ctx.solids.exportsDir, `${slug(project.name)}.xml`);
      writeFileSync(file, model.xml, 'utf8');
      const meshes = join(ctx.solids.exportsDir, meshdir);
      if (Object.keys(model.files ?? {}).length) mkdirSync(meshes, { recursive: true });
      for (const [name, bytes] of Object.entries(model.files ?? {})) writeFileSync(join(meshes, name), bytes);
      return { path: file, bodies: (model.xml.match(/<body /g) ?? []).length, joints: model.joints.length, mass_kg: model.mass_kg, notes: model.notes, ...(model.sensors ? { sensors: model.sensors } : {}) };
    },
  );

  tool(
    'export_robot_description',
    {
      description: `Write the robot description a simulator or a trainer needs, into a new folder of its own (named after the robot and the format, never one that is already there): "urdf" — what NVIDIA Isaac Lab's converter (convert_urdf.py) turns into USD, and ROS 2 reads; or "mjcf" — MuJoCo and Newton. Both carry each body's mass, centre of mass and inertia, its collision shapes, the parts' looks (the CAD kernel's surfaces of every part, binary STL under meshes/), and every joint with its axis, travel, and the torque and speed its servo states. ${MODEL} Answers with the bodies (parts, mass), the joints, the total mass, the files and notes of what was left out or could not be said in the format. Building the parts' surfaces can take a while the first time: if it answers pending, call it again with the same format and folder — it waits for the same export. The project is not changed.`,
      input: {
        format: z.enum(['urdf', 'mjcf']).describe('urdf for Isaac Lab and ROS 2, mjcf for MuJoCo and Newton'),
        folder: z.string().optional().describe("An existing folder (full path); the export's own folder is made inside it. Default: Robot Studio's exports folder"),
      },
    },
    async (a) => {
      if (a.folder && !isAbsolute(a.folder)) throw new Error('"folder" must be a full path.');
      // Asked again while it runs — after a pending answer — the same export is waited for, never a second one started.
      const key = `${a.format}|${a.folder ?? ''}`;
      const running = exporting.get(key);
      if (running) return finish(key, running);
      const work = (async () => {
        const { project, lookup } = store;
        const mecanum = project.driveBase?.kind === 'mecanum';
        const base = mecanum && a.format === 'mjcf' ? resolveDriveBase(project, lookup) : undefined;
        const built = buildRobotModel(project, lookup, await shapes.of(project, lookup, { visuals: true }));
        const model = await settled(built, base);
        const folder = newFolder(a.folder ?? ctx.solids.exportsDir, `${project.name}-${a.format}`);
        const name = slug(project.name);
        let path: string;
        let written: Record<string, Uint8Array>;
        let notes: string[];
        if (a.format === 'urdf') {
          const urdf = writeUrdf(model);
          path = join(folder, `${name}.urdf`);
          written = { [`${name}.urdf`]: Buffer.from(urdf.urdf, 'utf8'), ...urdf.files };
          notes = mecanum ? [...urdf.notes, 'Passive mecanum roller contact is available in the MJCF export. URDF keeps the wheel envelope.'] : urdf.notes;
        } else {
          const mjcf = writeMjcf(model, { meshdir: 'meshes', base });
          path = join(folder, `${name}.xml`);
          written = { [`${name}.xml`]: Buffer.from(mjcf.xml, 'utf8'), ...Object.fromEntries(Object.entries(mjcf.files ?? {}).map(([k, v]) => [`meshes/${k}`, v])) };
          notes = mjcf.notes;
        }
        for (const [file, bytes] of Object.entries(written)) {
          mkdirSync(dirname(join(folder, file)), { recursive: true });
          writeFileSync(join(folder, file), bytes);
        }
        return {
          format: a.format,
          path,
          folder,
          files: Object.keys(written).length,
          bodies: model.bodies.map((b) => ({ name: b.name, parent: b.parent, joint: b.joint ?? null, parts: b.parts.length, mass_kg: Math.round(b.inertial.mass * 1000) / 1000, collision_shapes: b.collisions.length })),
          joints: model.joints.map((j) => ({
            id: j.id, name: j.name, model_name: j.mj, type: j.type, parent: j.parent, child: j.child, axis: j.axis,
            ...(j.type === 'continuous' ? {} : { lower: j.lower, upper: j.upper }),
            unit: j.type === 'prismatic' ? 'm' : 'rad',
            ...(j.actuator ? { driven_by: j.actuator.part, ...(j.actuator.stall !== undefined ? { stall: j.actuator.stall } : {}) } : {}),
          })),
          mass_kg: model.mass_kg,
          ...(model.sensors ? { sensors: model.sensors } : {}),
          excluded_pairs: model.exclude.length - built.exclude.length,
          notes,
        };
      })();
      exporting.set(key, work);
      return finish(key, work);
    },
  );
}
