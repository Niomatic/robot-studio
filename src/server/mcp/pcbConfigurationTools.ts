import { z } from 'zod';
import type { Command } from '@core/commands';
import { boardById, boardLayout } from '@core/boards';
import { pcbConfiguration, PCB_MASK_COLORS } from '@core/pcbConfiguration';
import { PCB_UNITS } from '@core/pcbUnits';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec2 } from './schemas';

const engineeringSchema = z.object({
  temperatureRise: z.number(), ambient: z.number(), minCopper: z.number(), minPlating: z.number(),
  widthTolerance: z.number(), drillTolerance: z.number(),
  currents: z.array(z.object({ netId: z.string(), current: z.number() }).strict()).max(512),
  notes: z.array(z.string()).max(64), sources: z.array(z.string()).max(64),
}).strict();

const target = z.object({ target: z.number(), tolerance: z.number() }).strict();
const netClassesSchema = z.object({
  classes: z.array(z.object({ id: z.string(), name: z.string(), trackWidth: z.number(), minWidth: z.number(), maxWidth: z.number(), clearance: z.number(), viaDrill: z.number().optional(), viaDiameter: z.number().optional() }).strict()).max(128),
  assignments: z.array(z.object({ netId: z.string(), classId: z.string() }).strict()).max(4096),
}).strict();
const routingSchema = z.object({
  pairs: z.array(z.object({ id: z.string(), name: z.string(), positiveNetId: z.string(), negativeNetId: z.string(), width: z.number(), gap: z.number(), viaGap: z.number() }).strict()).max(1024),
  lengthTargets: z.array(z.object({ netId: z.string(), target: z.number(), tolerance: z.number() }).strict()).max(1024),
  pairTargets: z.array(z.object({ pairId: z.string(), length: target.optional(), skew: target.optional() }).strict()).max(1024),
}).strict();

export const pcbConfigurationPatchSchema = z.object({
  width: z.number().optional(), height: z.number().optional(),
  units: z.enum(PCB_UNITS).optional(),
  stackup: z.object({ copperLayers: z.union([z.literal(2), z.literal(4), z.literal(6)]).optional(), thickness: z.number().optional(), copperThickness: z.number().optional(), solderMaskColor: z.enum(PCB_MASK_COLORS).optional() }).strict().optional(),
  rules: z.object({ signalWidth: z.number().optional(), powerWidth: z.number().optional(), clearance: z.number().optional(), edgeClearance: z.number().optional(), viaDrill: z.number().optional(), viaDiameter: z.number().optional() }).strict().optional(),
  holes: z.array(z.object({ id: z.string(), at: vec2, diameter: z.number() }).strict()).max(128).optional(),
  engineering: engineeringSchema.nullable().optional(),
  routing: routingSchema.nullable().optional(),
  netClasses: netClassesSchema.nullable().optional(),
}).strict();

export function registerPcbConfigurationTools(tool: ToolRegistrar, { store }: McpContext, run: (command: Command) => Record<string, unknown>): void {
  tool('get_pcb_configuration', { description: 'Read one board’s real stackup, enabled copper layers, fabrication rules and nonplated mounting holes. Numeric geometry remains millimetres throughout; units is the board-wide UI display preference (mm, mil or in). Generic FR4 uses equal dielectric gaps; it is not an impedance-qualified vendor stack. Existing copper is never silently reassigned.', input: { boardId: z.string().optional() } }, ({ boardId }) => {
    const board = boardById(store.project, boardId), pcb = boardLayout(store.project, board.id);
    return { projectId: store.project.id, boardId: board.id, width: pcb.width, height: pcb.height, ...pcbConfiguration(pcb) };
  });
  tool('set_pcb_configuration', { description: 'Atomically configure an independent PCB: display units (mm, mil or in), rectangle dimensions, 2/4/6 copper layers, board and per-layer copper thickness, mask color, routing rules and NPTH mounting holes. Engineering holds explicit current budgets (A), temperature rise/ambient (C), minimum copper/plating and drill loss (mm), fractional track width loss, source URLs and assembly notes; it replaces the whole profile, null removes it. This is calculation input, never hardware approval. One Undo step; partial nested settings preserve other agents’ edits. Reducing the stack is rejected if copper uses a removed layer. Optional projectId and expected edited fields reject stale dialogs. routing defines explicit differential pairs (positive/negative net IDs, width, gap, viaGap), per-net length targets and independent pair length/skew targets in mm. netClasses defines explicit named classes with minWidth/trackWidth/maxWidth, clearance and optional paired viaDrill/viaDiameter, plus one classId per assigned board netId. Native KiCad enforces these during routing, filling, DRC and output. Unassigned nets retain board defaults. All numeric lengths remain millimetres regardless of units; changing units only changes display. holes, engineering, routing and netClasses replace their full values; protect them with expected fields.', write: true, input: { boardId: z.string().optional(), projectId: z.string().optional(), configuration: pcbConfigurationPatchSchema, expected: pcbConfigurationPatchSchema.optional() } }, (args) => run({ type: 'pcb.configure', ...args }));
}
