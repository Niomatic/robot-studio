import { z } from 'zod';
import type { Command } from '@core/commands';
import { boardById, boardLayout } from '@core/boards';
import { PCB_STITCHING_DEFAULTS, stitchingVias } from '@core/pcbStitching';
import { PCB_TEARDROP_DEFAULTS } from '@core/pcbTeardrops';
import type { McpContext, ToolRegistrar } from '../mcp';

const teardrops = z.object({
  vias: z.boolean().optional().describe('Teardrops where a track meets a via (default true).'),
  pads: z.boolean().optional().describe('Teardrops where a track meets a plated through-hole or surface-mount pad (default true).'),
  lengthRatio: z.number().min(.1).max(2).optional().describe(`Preferred length as a share of the pad or via size (default ${PCB_TEARDROP_DEFAULTS.lengthRatio}).`),
  maxLength: z.number().min(0).max(10).optional().describe(`Longest teardrop in mm, 0 = no limit (default ${PCB_TEARDROP_DEFAULTS.maxLength}).`),
  widthRatio: z.number().min(.1).max(2).optional().describe(`Preferred width as a share of the pad or via size (default ${PCB_TEARDROP_DEFAULTS.widthRatio}).`),
  maxWidth: z.number().min(0).max(10).optional().describe(`Widest teardrop in mm, 0 = no limit (default ${PCB_TEARDROP_DEFAULTS.maxWidth}).`),
  curved: z.boolean().optional().describe('Curved sides (default true) rather than straight ones.'),
}).strict();

const stitching = z.object({
  id: z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/).describe('Stable ID of this stitching, e.g. "SGND". Stitching again with the same ID replaces its vias.'),
  name: z.string().min(1).max(120).optional(),
  netId: z.string().min(1).describe('The net whose pours are tied together; it needs a copper pour on two or more layers.'),
  pitch: z.number().min(1).max(50).optional().describe(`Grid spacing in mm (default ${PCB_STITCHING_DEFAULTS.pitch}).`),
  diameter: z.number().min(.3).max(5).optional().describe('Via copper diameter in mm (default: the board via rule).'),
  drill: z.number().min(.15).max(4).optional().describe('Via hole in mm (default: the board via rule).'),
  margin: z.number().min(0).max(5).optional().describe(`Copper kept all round each via inside the pours, mm (default ${PCB_STITCHING_DEFAULTS.margin}).`),
  pattern: z.enum(['grid', 'staggered']).optional().describe(`Square grid, or rows offset by half a pitch (default ${PCB_STITCHING_DEFAULTS.pattern}).`),
}).strict();

/** Teardrops and stitching vias: both made by KiCad's own core and checked by its DRC. */
export function registerPcbFinishingTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const scope = { projectId: z.string().optional(), boardId: z.string().optional() };
  tool('set_pcb_teardrops', {
    description: 'Turn teardrops on for a board (with optional sizes) or off (teardrops: null). KiCad\'s own TEARDROP_MANAGER makes them at every track-to-via and track-to-pad joint during the native fill, as KiCad does: none where the pad and the track lie in a pour of their own net, none where the track is as wide as the pad. The fill becomes stale: start fill_pcb_zones afterwards; the teardrops then appear as copper in get_pcb_zones (includeFill: teardrops), in 2D/3D and in the fabrication files. One Undo step.',
    write: true, input: { ...scope, teardrops: teardrops.nullable() },
  }, (args) => run({ type: 'pcb.teardrops.set', ...args } as Command));
  if (ctx.zones) {
    const service = ctx.zones;
    tool('stitch_pcb_vias', {
      description: 'Stitch a net\'s copper pours together with a field of free vias (KiCad\'s stitching vias). Needs pours of that net on two or more copper layers. On an immutable board snapshot, KiCad fills the pours, vias are placed on the grid only where KiCad\'s fill has that net\'s copper on every such layer (keeping margin, clearance from every pad and via and KiCad\'s hole-to-hole distance), KiCad refills and runs its DRC, and every via the DRC names is removed before the last fill. Returns a job at once: poll get_pcb_zone_fill_job; its result says how many vias were kept and rejected. Stitching again with the same id replaces its vias; the vias and the new fill are stored together as one Undo step, only if the board did not change meanwhile. Routing keeps clear of stitching vias. KiCad has no automatic stitcher of its own: the grid is Robot Studio\'s, the vias, the connection to the planes and the check are KiCad\'s.',
      write: true, input: { ...scope, stitching },
    }, (args) => service.start(args, 'mcp'));
  }
  tool('remove_pcb_stitching', {
    description: 'Remove a via stitching and every via it placed (the fill becomes stale; refill afterwards). One Undo step.',
    write: true, input: { ...scope, id: z.string() },
  }, (args) => run({ type: 'pcb.stitching.remove', ...args } as Command));
  tool('get_pcb_finishing', {
    description: 'Read a board\'s teardrop settings and via stitchings, each with the number of vias it placed.',
    input: { boardId: z.string().optional() },
  }, (args) => {
    const boardId = boardById(ctx.store.project, args.boardId).id, pcb = boardLayout(ctx.store.project, boardId);
    return { boardId, teardrops: pcb.teardrops ?? null, stitching: (pcb.stitching ?? []).map((item) => ({ ...item, vias: stitchingVias(pcb, item.id).length })) };
  });
}
