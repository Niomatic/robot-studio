import { z } from 'zod';
import type { Command } from '@core/commands';
import { joints } from '@core/joints';
import { motionDuration, motionJoints, motionOf, motionSpeeds, valuesAt } from '@core/motion';
import type { Motion, Project } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

const keyframeSchema = z.object({
  at: z.number().min(0).describe('Seconds from the start of the motion'),
  joints: z.record(z.string(), z.number()).describe('Joint id or name → value (degrees or mm), e.g. {"L1 femur": 20, "L1 tibia": -15}'),
});

const nameOf = (project: Project): ((id: string) => string) => {
  const names = new Map(joints(project).map((m) => [m.id, m.joint.name]));
  return (id) => names.get(id) ?? id;
};

/** Joint values keyed the way people and agents read them: by joint name. */
const named = (project: Project, values: Record<string, number>): Record<string, number> => {
  const name = nameOf(project);
  return Object.fromEntries(Object.entries(values).map(([id, v]) => [name(id), Math.round(v * 100) / 100]));
};

const summary = (project: Project, m: Motion) => ({ id: m.id, name: m.name, loop: m.loop, duration_s: motionDuration(m), keyframes: m.keyframes.length, joints: motionJoints(m).map(nameOf(project)) });

/** MCP tools for motions: the robot's joints over time. */
export function registerMotionTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('list_motions', { description: 'The motions of the robot (poses, gestures, gait cycles): id, name, whether it repeats, how long it is, how many keyframes it has and which joints it moves. Use get_motion for the keyframes.' }, () => ({
    motions: store.project.motions.map((m) => summary(store.project, m)),
  }));

  tool(
    'get_motion',
    {
      description: 'One motion in full: every keyframe (time in seconds, joint values by joint name) and the fastest each joint has to move. With "at", also where its joints stand at that time.',
      input: { motion: z.string().describe('Motion id or name'), at: z.number().min(0).optional().describe('Seconds; returns the interpolated pose at that moment') },
    },
    (a) => {
      const m = motionOf(store.project, a.motion);
      const name = nameOf(store.project);
      return {
        ...summary(store.project, m),
        keyframes: m.keyframes.map((k) => ({ at: k.at, joints: named(store.project, k.joints) })),
        fastest: motionSpeeds(m).map((s) => ({ joint: name(s.joint), per_second: Math.round(s.speed), from_s: s.from, to_s: s.to })),
        ...(a.at === undefined ? {} : { pose_at: { at: a.at, joints: named(store.project, valuesAt(m, a.at)) } }),
      };
    },
  );

  tool(
    'set_motion',
    {
      description:
        'Create a motion, or change one (give its id): its name, whether it repeats, and — when "keyframes" is given — all of its keyframes at once. A keyframe says where some joints stand at a time; between two keyframes that mention a joint it moves evenly, and a joint a keyframe does not mention keeps moving towards the next one that does. For a motion that repeats (a gait cycle) make the last keyframe equal the first. Values must lie inside each joint\'s travel. The answer reports motions that ask a servo to turn faster than it can (motion.too_fast); run check_motion afterwards to test it for collisions.',
      write: true,
      input: {
        id: z.string().optional().describe('Motion id or name to change; leave out to create one'),
        name: z.string().optional().describe('Required for a new motion, e.g. "Walk forward"'),
        loop: z.boolean().optional().describe('Repeat from the start when it ends'),
        keyframes: z.array(keyframeSchema).optional().describe('Replaces every keyframe of the motion'),
      },
    },
    (a) => run({ type: 'motion.set', id: a.id, name: a.name, loop: a.loop, keyframes: a.keyframes }),
  );

  tool(
    'set_keyframe',
    {
      description: 'Put one keyframe into a motion at a time, replacing a keyframe already at that time. Without "joints" it records where every joint of the robot stands right now — pose the robot with move_joints, then record.',
      write: true,
      input: { motion: z.string().describe('Motion id or name'), at: keyframeSchema.shape.at, joints: keyframeSchema.shape.joints.optional() },
    },
    (a) => run({ type: 'motion.keyframe', motion: a.motion, at: a.at, joints: a.joints }),
  );

  tool('remove_keyframe', { description: 'Remove the keyframe at a time from a motion.', write: true, input: { motion: z.string(), at: z.number().min(0) } }, (a) => run({ type: 'motion.keyframe.remove', motion: a.motion, at: a.at }));

  tool('remove_motion', { description: 'Delete a motion.', write: true, input: { motion: z.string().describe('Motion id or name') } }, (a) => run({ type: 'motion.remove', id: a.motion }));

  tool(
    'pose_from_motion',
    {
      description: 'Put the robot in the pose a motion has at a given time (the joints the motion moves; the others stay). Use it to look at one moment with capture_view, or to test it with simulate_stand.',
      write: true,
      input: { motion: z.string().describe('Motion id or name'), at: z.number().min(0).describe('Seconds from the start') },
    },
    (a) => run({ type: 'joint.move', values: named(store.project, valuesAt(motionOf(store.project, a.motion), a.at)) }),
  );

  tool(
    'play_motion',
    {
      description: 'Show a motion to the person at the window: switches to the Motion place and plays it there (kinematics only: the body is held still). With stop=true playback ends and the robot is shown in its own pose again.',
      input: { motion: z.string().optional().describe('Motion id or name'), stop: z.boolean().optional() },
    },
    (a) => {
      if (a.stop || !a.motion) return store.setUi({ playing: null }, 'mcp');
      return store.setUi({ workspace: 'motion', playing: motionOf(store.project, a.motion).id }, 'mcp');
    },
  );

  tool(
    'check_motion',
    {
      description:
        'Play a motion through the real solids: all of its joints move together and at every moment (every keyframe, and in between so that no joint moves more than 10° from one moment to the next) the moving parts are tested against the rest of the robot. Returns the moments at which parts collide, with the two parts, the shared volume and where. This finds what check_joint_travel cannot: two limbs that run into each other because they move at the same time. "pending" means it was still running — the results are remembered, so calling again continues.',
      input: { motion: z.string().describe('Motion id or name') },
    },
    async (a) => {
      const motion = motionOf(store.project, a.motion);
      const rev = store.rev;
      const report = await settleWithin(ctx.motions.check(store.project, store.lookup, motion, () => store.rev !== rev), `Testing motion ${motion.name}`, 'check_motion again');
      if ('pending' in report) return report;
      return { ...report, clear: report.complete && report.collisions.length === 0 };
    },
  );
}
