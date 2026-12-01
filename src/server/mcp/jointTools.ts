import { z } from 'zod';
import type { Command } from '@core/commands';
import { jointOf, jointUnit, joints, movingParts } from '@core/joints';
import { jointTravelPerRev } from '@core/transmission';
import type { McpContext, ToolRegistrar } from '../mcp';

/** MCP tools for joints: mates that keep one freedom, their poses and their travel. */
export function registerJointTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('list_joints', { description: 'Every joint of the robot: its id (the mate it lives on), name, type, travel limits, where it stands now, which port it turns about, the part that drives it, the transmission of a slide with how far it travels per motor turn, and the parts that move with it.' }, () => ({
    joints: joints(store.project).map((m) => ({
      id: m.id,
      ...m.joint,
      ...(m.joint.transmission ? { travel_per_rev_mm: jointTravelPerRev(store.project, store.lookup, m.joint) ?? null } : {}),
      unit: jointUnit(m.joint).trim(),
      about: `${m.a.partId}.${m.a.portId}`,
      child: `${m.b.partId}.${m.b.portId}`,
      moves: movingParts(store.project, m),
    })),
  }));

  tool(
    'set_joint',
    {
      description:
        'Turn a mate into a joint (or change one): part B and everything mated onto it can turn about the axis of port A (revolute with limits, or continuous with no limits, in degrees by the right-hand rule) or slide along it (prismatic, mm). Give min and max for revolute and prismatic joints around the pose the new mate was made in (0). Omit both for a continuous joint, such as a wheel axle. Give the servo or motor driving it as actuator. A slide driven by a rotary motor also names its transmission: the timing pulley, lead screw or pinion whose module states how far it travels per turn (travel_per_rev_mm, lead_mm); null removes it. Robot Studio tests the travel (one turn for a continuous joint) for collisions and reports jams (joint.collision).',
      write: true,
      input: {
        mateId: z.string().describe('Mate to make movable, e.g. "MT3"'),
        type: z.enum(['revolute', 'prismatic', 'continuous']).optional().describe('Default revolute'),
        name: z.string().optional().describe('Unique label such as "L1 femur"; firmware and motions use it'),
        min: z.number().optional().describe('Lower travel bound, required except for continuous joints'),
        max: z.number().optional().describe('Upper travel bound, required except for continuous joints'),
        actuator: z.string().optional().describe('Part id of the servo / motor that drives the joint'),
        transmission: z.string().nullable().optional().describe('Prismatic only: part id of the pulley / lead screw / pinion turning the motor into travel'),
        requireRigid: z.literal(true).optional().describe('Only create a new joint, refusing a mate that already has one'),
      },
    },
    (a) => run({ type: 'joint.define', mateId: a.mateId, requireRigid: a.requireRigid, joint: { type: a.type, name: a.name, min: a.min, max: a.max, actuator: a.actuator, transmission: a.transmission } }),
  );

  tool('remove_joint', { description: 'Make a joint rigid again (the mate stays, the parts stay where they are).', write: true, input: { joint: z.string().describe('Joint id or name') } }, (a) =>
    run({ type: 'joint.define', mateId: jointOf(store.project, a.joint).id, joint: null }),
  );

  tool(
    'move_joints',
    {
      description: 'Put joints at new values — a pose. Keys are joint ids or names, values are degrees (revolute and continuous) or mm (prismatic) within each bounded joint\'s travel. The parts beyond each joint move with it, and the answer tells you if the new pose makes parts collide.',
      write: true,
      input: { values: z.record(z.string(), z.number()).describe('e.g. {"L1 coxa": 20, "L1 femur": -35}') },
    },
    (a) => run({ type: 'joint.move', values: a.values }),
  );

  tool(
    'check_joint_travel',
    {
      description:
        'Move joints through their whole travel, one at a time with the others standing still, and test the parts they carry against the rest of the robot (real solids). For each joint: the values at which something collides (with the two parts, the shared volume and where), and the collision-free range around where it stands now. A collision\'s "posed" lists the other joints, away from rest, that move one of the two parts: it happens in the pose they give (a neighbouring leg turned towards this one), and may not in the built pose. Without "joints" every joint is tested — that can take a while on a large robot; "pending" means it was still running.',
      input: { joints: z.array(z.string()).optional().describe('Joint ids or names; default all') },
    },
    async (a) => {
      const only = a.joints?.map((ref) => jointOf(store.project, ref).id);
      const rev = store.rev;
      const done = ctx.travel.sweep(store.project, store.lookup, () => store.rev !== rev, only);
      const reports = await Promise.race([done, new Promise<null>((resolve) => setTimeout(() => resolve(null), 45_000).unref?.())]);
      if (!reports) return { pending: true, hint: 'Still testing; the results are remembered, so calling again continues where it was. Name fewer joints for a quicker answer.' };
      return {
        checked_every:
          '15° (revolute and continuous) or 1/8 of the travel (prismatic); also in the middle of every stretch where a moving part\'s box crosses another part\'s box between two steps, so a thin part passing a thin part is not stepped over; and where a collision starts and ends to within 1/8 of a step',
        joints: reports,
      };
    },
  );
}
