import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { buildMjcf } from '@core/mjcf';
import type { McpContext, ToolRegistrar } from '../mcp';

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
