import { z } from 'zod';
import { ACTUATOR_MODES, ACTUATOR_SOURCES, MAX_ACTUATOR_DELAY_S, resolveActuator } from '@core/actuators';
import { fitActuatorStep } from '@core/actuatorStep';
import type { Command } from '@core/commands';
import { defOf, partOf } from '@core/commands/shared';
import type { McpContext, ToolRegistrar } from '../mcp';

export const actuatorProfileSchema = z.strictObject({
  mode: z.enum(ACTUATOR_MODES), stall_Nm: z.number().positive(), no_load_rad_s: z.number().positive(),
  reducer_ratio: z.number().positive(), rotor_inertia_kg_m2: z.number().nonnegative(), delay_s: z.number().min(0).max(MAX_ACTUATOR_DELAY_S),
  kp: z.number().positive().optional(), kd: z.number().nonnegative().optional(),
  source: z.strictObject({ kind: z.enum(ACTUATOR_SOURCES), reference: z.string().min(1).max(500), nominal_reference: z.string().min(1).max(500).optional() }),
});

export function registerActuatorTools(tool: ToolRegistrar, { store }: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const model = (partId: string) => {
    const part = partOf(store.project, partId);
    const def = defOf(store.lookup, part.moduleId);
    return { partId, override: part.actuator ?? null, module: def.actuator ?? null, ...resolveActuator(part, def) };
  };
  tool('get_actuator_model', {
    description: 'Read a motor’s project override, catalogue model and effective model. Catalogue ratings with unknown rotor inertia or delay are marked assumed.', input: { partId: z.string() },
  }, ({ partId }) => model(partId));
  tool('set_actuator_model', {
    description: 'Set an actuator profile for this installed part. Torque and no-load speed are after the reducer, rotor inertia is at the motor shaft, kp is N·m/rad and kd is N·m·s/rad. Include a source. Pass profile null to restore the module model.',
    write: true, input: { partId: z.string(), profile: actuatorProfileSchema.nullable() },
  }, (a) => run({ type: 'actuator.set', ...a }));
  tool('identify_actuator', {
    description: 'Fit position gains and delay to an unsaturated recorded step, report its RMS angle error and return the proposed actuator model. Give the effective joint inertia of the recording rig in kg·m². Times start at zero when the command stepped. This fits existing data and leaves the design as it was. Save with set_actuator_model.',
    input: { partId: z.string(), target_rad: z.number(), effective_inertia_kg_m2: z.number().positive(), reference: z.string().min(1).max(500), samples: z.array(z.strictObject({ t_s: z.number().nonnegative(), position_rad: z.number() })).min(12).max(512) },
  }, ({ partId, ...step }) => {
    const current = model(partId).profile;
    if (!current) throw new Error('Give the actuator its nominal physical ratings before identifying the step response.');
    return fitActuatorStep(current, step);
  });
}
