import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { atRest } from '@core/drive';
import { buildMjcf } from '@core/mjcf';
import { motionDuration, motionOf, valuesAt } from '@core/motion';
import type { McpContext, ToolRegistrar } from '../mcp';
import { simulateMotion } from '../sim/SimEngine';

/** MCP tools for the physics of the robot: simulating it and handing its model to other simulators. */
export function registerPhysicsTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store } = ctx;

  tool(
    'simulate_stand',
    {
      description:
        'Stand the robot up in the physics engine (MuJoCo) in the pose it is in now, under gravity, every driven joint holding its position: does it stay up (how far the body sinks and tips), and what torque does each joint need compared with the stall torque of its servo (load_pct). Parts are simulated as boxes of their size and mass that touch the ground only — parts do not push against each other. Pose the robot with move_joints first to test another stance.',
      input: { seconds: z.number().min(0.2).max(10).optional().describe('Simulated time, default 2 s') },
    },
    (a) => ctx.physics.stand(store.project, store.lookup, a.seconds),
  );

  tool(
    'simulate_motion',
    {
      description:
        'Play a motion through the physics engine (MuJoCo): the robot stands on the ground as it is built, its servos follow the motion, and gravity, friction and the strength of the servos decide what happens. Returns how far the body went (forward_mm, left_mm, turned_deg), the most it leaned, the hardest any servo had to work (percent of its stall torque) and whether it fell. A motion that repeats is played again and again for the time given. Nothing in the project changes. Limits: every part is a box of its size and mass that touches the ground but not other parts.',
      input: { motion: z.string().describe('Motion id or name'), seconds: z.number().min(0.2).max(30).optional().describe('Simulated time, default 4 s') },
    },
    (a) => {
      const motion = motionOf(store.project, a.motion);
      const length = motionDuration(motion);
      if (length <= 0) throw new Error(`Motion ${motion.name} has no length yet: it needs keyframes at two different times.`);
      return simulateMotion(buildMjcf(atRest(store.project, store.lookup), store.lookup), (t) => valuesAt(motion, motion.loop ? t % length : Math.min(t, length)), a.seconds ?? 4);
    },
  );

  tool(
    'export_mjcf',
    {
      description: 'Write the robot as a MuJoCo model (MJCF XML): bodies from the parts rigidly mated together, hinges and slides from the joints, a position servo on every driven joint. NVIDIA Isaac Sim imports this file directly, for simulation beyond what Robot Studio does. Returns the file path.',
    },
    () => {
      const model = buildMjcf(store.project, store.lookup);
      const file = join(ctx.solids.exportsDir, `${store.project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot'}.xml`);
      writeFileSync(file, model.xml, 'utf8');
      return { path: file, bodies: (model.xml.match(/<body /g) ?? []).length, joints: model.joints.length, mass_kg: model.mass_kg, notes: model.notes };
    },
  );
}
