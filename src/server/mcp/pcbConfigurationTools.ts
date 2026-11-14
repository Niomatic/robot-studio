import { z } from 'zod';
import type { Command } from '@core/commands';
import { boardById, boardLayout } from '@core/boards';
import { pcbConfiguration, PCB_MASK_COLORS } from '@core/pcbConfiguration';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec2 } from './schemas';

const engineeringSchema = z.object({
  temperatureRise: z.number(), ambient: z.number(), minCopper: z.number(), minPlating: z.number(),
  widthTolerance: z.number(), drillTolerance: z.number(),
  currents: z.array(z.object({ netId: z.string(), current: z.number() }).strict()).max(512),
  notes: z.array(z.string()).max(64), sources: z.array(z.string()).max(64),
}).strict();

export const pcbConfigurationPatchSchema = z.object({
  width: z.number().optional(), height: z.number().optional(),
  stackup: z.object({ copperLayers: z.union([z.literal(2), z.literal(4), z.literal(6)]).optional(), thickness: z.number().optional(), copperThickness: z.number().optional(), solderMaskColor: z.enum(PCB_MASK_COLORS).optional() }).strict().optional(),
  rules: z.object({ signalWidth: z.number().optional(), powerWidth: z.number().optional(), clearance: z.number().optional(), edgeClearance: z.number().optional(), viaDrill: z.number().optional(), viaDiameter: z.number().optional() }).strict().optional(),
  holes: z.array(z.object({ id: z.string(), at: vec2, diameter: z.number() }).strict()).max(128).optional(),
  engineering: engineeringSchema.nullable().optional(),
}).strict();

export function registerPcbConfigurationTools(tool: ToolRegistrar, { store }: McpContext, run: (command: Command) => Record<string, unknown>): void {
  tool('get_pcb_configuration', { description: 'Read one board’s real stackup, enabled copper layers, fabrication rules and nonplated mounting holes. Millimetres throughout. Generic FR4 uses equal dielectric gaps; it is not an impedance-qualified vendor stack. Existing copper is never silently reassigned.', input: { boardId: z.string().optional() } }, ({ boardId }) => {
    const board = boardById(store.project, boardId), pcb = boardLayout(store.project, board.id);
    return { projectId: store.project.id, boardId: board.id, width: pcb.width, height: pcb.height, ...pcbConfiguration(pcb) };
  });
  tool('set_pcb_configuration', { description: 'Atomically configure an independent PCB: rectangle dimensions, 2/4/6 copper layers, board and per-layer copper thickness, mask color, routing rules and NPTH mounting holes. Engineering holds explicit current budgets (A), temperature rise/ambient (C), minimum copper/plating and drill loss (mm), fractional track width loss, source URLs and assembly notes; it replaces the whole profile, null removes it. This is calculation input, never hardware approval. One Undo step; partial nested settings preserve other agents’ edits. Reducing the stack is rejected if copper uses a removed layer. Optional projectId and expected edited fields reject stale dialogs. holes and engineering replace their full values; protect them with expected fields.', write: true, input: { boardId: z.string().optional(), projectId: z.string().optional(), configuration: pcbConfigurationPatchSchema, expected: pcbConfigurationPatchSchema.optional() } }, (args) => run({ type: 'pcb.configure', ...args }));
}
