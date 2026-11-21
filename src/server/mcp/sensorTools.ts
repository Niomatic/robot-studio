import { z } from 'zod';
import type { Command } from '@core/commands';
import { MIN_CONTACT_RADIUS_MM, SENSOR_ID, SENSOR_NAME_MAX, sensorAttachmentIssue } from '@core/sensors';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec3 } from './schemas';

const id = z.string().regex(SENSOR_ID);
const fields = { id, name: z.string().trim().min(1).max(SENSOR_NAME_MAX) };
const mount = { partId: z.string().min(1), position_mm: vec3.describe('Position in the mounted part’s local frame, mm') };
const sensor = z.discriminatedUnion('kind', [
  z.strictObject({ ...fields, ...mount, kind: z.literal('imu'), rotation_deg: vec3.describe('Orientation in the mounted part’s frame, Euler XYZ degrees') }),
  z.strictObject({ ...fields, kind: z.literal('joint_encoder'), jointId: z.string().min(1).describe('Mate id of the hinge or slide to measure') }),
  z.strictObject({ ...fields, ...mount, kind: z.literal('foot_contact'), radius_mm: z.number().min(MIN_CONTACT_RADIUS_MM).describe('Radius of the spherical contact zone in mm') }),
]);

export function registerSensorTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  tool('list_sim_sensors', {
    description: 'List the project’s declared ideal simulation sensors and any missing attachment references. Use simulate_stand for readings from a simulated stance.',
  }, () => {
    const { project } = ctx.store;
    return { sensors: (project.sensors ?? []).map((item) => {
      const issue = sensorAttachmentIssue(project, item);
      return issue ? { ...item, issue } : item;
    }) };
  });

  tool('set_sim_sensor', {
    description: 'Add or edit one ideal simulation sensor in an undoable step. A new id creates it. An existing id replaces its definition. IMU measures acceleration and angular velocity along its local axes. A joint encoder measures position and speed. Foot contact reports summed normal force in its local contact zone. The simulated sensor changes no hardware.',
    write: true,
    input: { sensor },
  }, (a) => run({ type: 'sensor.set', sensor: a.sensor }));

  tool('remove_sim_sensor', {
    description: 'Remove the project’s simulation sensor with this id in one undoable step.',
    write: true,
    input: { id },
  }, (a) => run({ type: 'sensor.remove', id: a.id }));
}
