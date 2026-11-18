import { z } from 'zod';
import type { Command } from '@core/commands';
import { boardById, boardLayout } from '@core/boards';
import { pcbConfiguration, PCB_MASK_COLORS } from '@core/pcbConfiguration';
import { PCB_COPPER_USES, PCB_SILK_COLORS } from '@core/pcbStack';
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

const maskSide = z.object({ color: z.enum(PCB_MASK_COLORS), thickness: z.number().optional() }).strict().nullable();

export const pcbConfigurationPatchSchema = z.object({
  width: z.number().optional(), height: z.number().optional(),
  units: z.enum(PCB_UNITS).optional(),
  stackup: z.object({
    copperLayers: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(6), z.literal(8), z.literal(10)]).optional(), thickness: z.number().optional(), copperThickness: z.number().optional(), solderMaskColor: z.enum(PCB_MASK_COLORS).optional(),
    side: z.enum(['top', 'bottom']).optional(),
    copper: z.array(z.object({ thickness: z.number(), use: z.enum(PCB_COPPER_USES).optional(), color: z.string().optional() }).strict()).max(10).optional(),
    dielectrics: z.array(z.object({ thickness: z.number(), kind: z.enum(['core', 'prepreg']).optional(), material: z.string().optional(), epsilon: z.number().optional(), lossTangent: z.number().optional() }).strict()).max(9).optional(),
    masks: z.object({ top: maskSide, bottom: maskSide }).strict().optional(),
    silkscreen: z.object({ top: z.enum(PCB_SILK_COLORS).nullable(), bottom: z.enum(PCB_SILK_COLORS).nullable() }).strict().optional(),
  }).strict().optional(),
  rules: z.object({ signalWidth: z.number().optional(), powerWidth: z.number().optional(), clearance: z.number().optional(), edgeClearance: z.number().optional(), viaDrill: z.number().optional(), viaDiameter: z.number().optional() }).strict().optional(),
  holes: z.array(z.object({ id: z.string(), at: vec2, diameter: z.number() }).strict()).max(128).optional(),
  engineering: engineeringSchema.nullable().optional(),
  routing: routingSchema.nullable().optional(),
  netClasses: netClassesSchema.nullable().optional(),
  // The board's shape (brief 159).
  outline: z.object({
    corner: z.number().min(0).optional().describe('Round every corner of the rectangular board to this radius, mm'),
    points: z.array(vec2).min(3).max(1024).optional().describe('An outline of its own, board mm, +Y down; it touches all four sides of the width × height box'),
    cutouts: z.array(z.union([
      z.object({ kind: z.literal('rect'), at: vec2.describe('Centre'), size: vec2, radius: z.number().min(0).optional() }).strict(),
      z.object({ kind: z.literal('circle'), at: vec2.describe('Centre'), diameter: z.number().positive() }).strict(),
      z.object({ kind: z.literal('polygon'), points: z.array(vec2).min(3).max(256) }).strict(),
    ])).max(64).optional().describe('Slots and windows milled through the board, inside its outline'),
  }).strict().nullable().optional(),
}).strict();

export function registerPcbConfigurationTools(tool: ToolRegistrar, { store }: McpContext, run: (command: Command) => Record<string, unknown>): void {
  tool('get_pcb_configuration', { description: 'Read one board’s real stackup, enabled copper layers, fabrication rules and nonplated mounting holes. stackup.stack is the whole stack resolved layer by layer: copper (layer, thickness, use, display colour), dielectrics (thickness, core or prepreg, material, εr, loss tangent), each side’s solder mask (colour, thickness, or null) and silkscreen ink (or null), and the total thickness. Numeric geometry remains millimetres throughout; units is the board-wide UI display preference (mm, mil or in). A board that gives no dielectrics of its own has equal FR4 gaps; no stack here is impedance-qualified. Existing copper is never silently reassigned.', input: { boardId: z.string().optional() } }, ({ boardId }) => {
    const board = boardById(store.project, boardId), pcb = boardLayout(store.project, board.id);
    return { projectId: store.project.id, boardId: board.id, width: pcb.width, height: pcb.height, ...pcbConfiguration(pcb), outline: pcb.outline ?? null };
  });
  tool('set_pcb_configuration', { description: 'Atomically configure an independent PCB: display units (mm, mil or in), rectangle dimensions, its outline (brief 159: corner rounds the rectangle\'s corners; points gives an outline of its own that touches every side of the width × height box; cutouts are slots and windows — rect with centre, size and corner radius, circle with centre and diameter, polygon — milled through it; null takes the outline back to the rectangle; KiCad cuts Edge.Cuts from it, clips the pours to it and checks copper against its edges), the stack (below), routing rules, routing rules and NPTH mounting holes. stackup: copperLayers 1 (single-sided: side says which face has the copper; no vias), 2, 4, 6, 8 or 10; copper lists every copper layer top to bottom (thickness mm — 0.035 is 1 oz —, use signal/plane/mixed, display colour #rrggbb); dielectrics lists every layer between two copper layers (count − 1, one for a single-sided board: its base), thickness mm, core or prepreg, material, epsilon, lossTangent; masks gives the top and bottom solder mask each its own colour and thickness, or null for none; silkscreen gives each side’s ink (white, black, yellow) or null. Given arrays set the total thickness; give copper and dielectrics together with a new copperLayers, or leave both out for even FR4 gaps. solderMaskColor alone recolours every mask. Engineering holds explicit current budgets (A), temperature rise/ambient (C), minimum copper/plating and drill loss (mm), fractional track width loss, source URLs and assembly notes; it replaces the whole profile, null removes it. This is calculation input, never hardware approval. One Undo step; partial nested settings preserve other agents’ edits. Reducing the stack is rejected if copper uses a removed layer. Optional projectId and expected edited fields reject stale dialogs. routing defines explicit differential pairs (positive/negative net IDs, width, gap, viaGap), per-net length targets and independent pair length/skew targets in mm. netClasses defines explicit named classes with minWidth/trackWidth/maxWidth, clearance and optional paired viaDrill/viaDiameter, plus one classId per assigned board netId. Native KiCad enforces these during routing, filling, DRC and output. Unassigned nets retain board defaults. All numeric lengths remain millimetres regardless of units; changing units only changes display. holes, engineering, routing and netClasses replace their full values; protect them with expected fields.', write: true, input: { boardId: z.string().optional(), projectId: z.string().optional(), configuration: pcbConfigurationPatchSchema, expected: pcbConfigurationPatchSchema.optional() } }, (args) => run({ type: 'pcb.configure', ...args }));
}
