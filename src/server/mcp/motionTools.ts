import { z } from 'zod';
import type { Command } from '@core/commands';
import { joints } from '@core/joints';
import { motionDuration, motionJoints, motionOf, motionSpeeds, valuesAt } from '@core/motion';
import type { Motion, Project } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';
import { showPlace } from './windowTools';

const keyframeSchema = z.object({
  at: z.number().min(0).describe('Seconds from the start of the motion'),
  joints: z.record(z.string(), z.number()).describe('Joint id or name → value (degrees or mm), e.g. {"L1 femur": 20, "L1 tibia": -15}'),
});

const flowStepSchema = z.object({
  kind: z.enum(['start', 'step', 'end']).describe('start: what sets the motion off · step: something the robot does · end: what stops it'),
  title: z.string().max(60).describe('A few plain words, e.g. "Legs A carry, legs B step"'),
  detail: z.string().max(120).optional(),
  span: z.tuple([z.number().min(0), z.number().min(0)]).optional().describe('For a step: [from, to] in seconds of the motion — the window lights the step while the motion is there'),
  lane: z.string().max(32).optional().describe('For a step: the lane it runs on — what of the robot does it, e.g. "Legs A", "Head". Steps on different lanes run at the same time; one lane runs one step at a time. Without one a step is on the lane "Robot"'),
  joints: z.array(z.string()).max(64).optional().describe('For a step: the joints (names or ids) it drives; its block draws their curves'),
  code: z.object({ partId: z.string().describe('The controller, e.g. U1'), path: z.string().describe('A file of that controller, e.g. gait.h'), find: z.string().describe('A piece of that file exactly as written there (one line is enough): the code that does this step') }).optional(),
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

const summary = (project: Project, m: Motion) => ({ id: m.id, name: m.name, loop: m.loop, duration_s: motionDuration(m), keyframes: m.keyframes.length, joints: motionJoints(m).map(nameOf(project)), flow_steps: m.flow?.steps.length ?? 0 });

/** MCP tools for motions: the robot's joints over time. */
export function registerMotionTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool(
    'set_motion_flow',
    {
      description:
        'Tell a motion as a flow a person can follow in the Motion place: what starts it ("start"), the actions it goes through ("step"), what ends it ("end") — each with the code that does it. The Motion place draws the steps as blocks on lanes over time: give each step a span (seconds of the motion) and a lane — what of the robot does it ("Legs A", "Head", "Gripper"). Actions that happen at the same time go on lanes of their own; one lane runs one action at a time, so steps of one lane must not overlap. Name an action after the function or block of the firmware that does it, point code.find at that code (its text must be in the file), and list the joints it drives so its block shows their curves. A flow has at most 64 steps on 12 lanes. Pass steps: null to take the flow away.',
      write: true,
      input: { motion: z.string().describe('Motion id or name'), steps: z.array(flowStepSchema).min(1).max(64).nullable() },
    },
    (a) => run({ type: 'motion.flow', motion: a.motion, steps: a.steps }),
  );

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
        ...(m.flow ? { flow: m.flow.steps.map((s) => (s.joints ? { ...s, joints: s.joints.map(name) } : s)) } : {}),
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
      const playing = motionOf(store.project, a.motion).id;
      showPlace(ctx, 'motion');
      return store.setUi({ playing }, 'mcp');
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
