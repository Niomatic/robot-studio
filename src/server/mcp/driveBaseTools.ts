import { z } from 'zod';
import type { Command } from '@core/commands';
import { DRIVE_BASE_KINDS, MAX_BASE_SPEED_M_S, MAX_BASE_YAW_RAD_S, MAX_DRIVE_WHEELS, resolveDriveBase } from '@core/drivebase';
import type { McpContext, ToolRegistrar } from '../mcp';

const wheel = z.strictObject({
  joint: z.string().min(1).describe('Id of the continuous mate that turns the wheel'),
  radius_mm: z.number().min(0.1).describe('Rolling radius in mm'),
  steering: z.string().min(1).optional().describe('Id of the driven revolute mate steering this wheel'),
  roller: z.union([z.literal(1), z.literal(-1)]).optional().describe('For mecanum: −1 at front-left and rear-right, +1 at front-right and rear-left'),
});

export function registerDriveBaseTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  tool('get_drive_base', {
    description: 'Read the saved drive base and the chassis-relative wheel positions and axes recognised from its joints. An invalid arrangement is returned with a finding so it can be repaired.',
  }, () => {
    const base = store.project.driveBase ?? null;
    try {
      return { base, resolved: resolveDriveBase(store.project, store.lookup) };
    } catch (err) {
      return { base, finding: err instanceof Error ? err.message : String(err) };
    }
  });
  tool('set_drive_base', {
    write: true,
    description: 'Configure the robot’s wheeled base in one Undo step. Set up continuous wheel mates and their motors first. The chassis faces +X, with +Y left and +Z up. Wheel centres and drive signs come from the assembly. Differential uses driven wheels on both sides, mecanum needs four corner wheels with handed 45° rollers, and steered needs fixed wheels on one axle and one or more wheels carried by steering joints. Pass clear=true by itself to remove the setup.',
    input: {
      clear: z.literal(true).optional(),
      kind: z.enum(DRIVE_BASE_KINDS).optional(),
      wheels: z.array(wheel).min(2).max(MAX_DRIVE_WHEELS).optional(),
    },
  }, (a) => {
    if (a.clear && a.kind === undefined && a.wheels === undefined) return run({ type: 'driveBase.set', base: null });
    if (a.clear || a.kind === undefined || a.wheels === undefined) throw new Error('Give kind and wheels together, or clear=true by itself.');
    return run({ type: 'driveBase.set', base: { kind: a.kind, wheels: a.wheels } });
  });
  tool('simulate_base', {
    description: 'Apply a constant chassis speed in MuJoCo in a separate simulation and report the measured forward_mm, left_mm, turned_deg, tilt, motor load, and falls. It uses the same wheel drive as Robot Controls. Lateral motion requires mecanum. Steered bases need forward or reverse motion to turn. This does not change the project or move hardware.',
    input: {
      forward_m_s: z.number().min(-MAX_BASE_SPEED_M_S).max(MAX_BASE_SPEED_M_S),
      left_m_s: z.number().min(-MAX_BASE_SPEED_M_S).max(MAX_BASE_SPEED_M_S),
      yaw_rad_s: z.number().min(-MAX_BASE_YAW_RAD_S).max(MAX_BASE_YAW_RAD_S),
      seconds: z.number().min(0.2).max(10).optional().describe('Seconds of simulation after settling, default 2'),
    },
  }, ({ seconds, ...velocity }) => ctx.physics.simulateBase(store.project, store.lookup, velocity, seconds ?? 2));
}
