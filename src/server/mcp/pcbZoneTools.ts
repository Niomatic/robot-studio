import { z } from 'zod';
import type { Command } from '@core/commands';
import { boardById, projectForBoard } from '@core/boards';
import { PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
import { PCB_ZONE_CONNECTIONS, pcbRegionsRebuildAutomatically, pcbZoneFillStatus } from '@core/pcbZones';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec2 } from './schemas';

const polygon = z.object({ outer: z.array(vec2).min(3).max(8193), holes: z.array(z.array(vec2).min(3).max(8193)).max(256).default([]) }).strict();
const id = z.string().min(1).max(64);
const zone = z.object({ id: id.optional().describe('Left out on a new pour: one is made (Z1, Z2 …)'), name: z.string().min(1).max(120).optional(), netId: z.string().min(1), layer: z.enum(PCB_COPPER_LAYERS), polygon, priority: z.number().int().min(0).max(1000).optional(), clearance: z.number().min(.1).max(10).optional(), minThickness: z.number().min(.1).max(10).optional(), connection: z.enum(PCB_ZONE_CONNECTIONS).optional().describe('How the pour meets its net\'s pads: thermal reliefs, solid, thermal-tht (reliefs on through-hole pads, surface-mount lands solid) or none'), thermalGap: z.number().min(.1).max(10).optional(), thermalSpokeWidth: z.number().min(.1).max(10).optional(), islandRemoval: z.enum(['always', 'never', 'area']).optional(), minIslandArea: z.number().min(0).max(1000000).optional(), smoothing: z.enum(['chamfer', 'fillet']).optional().describe('Corners of the outline chamfered or rounded by KiCad before it fills'), smoothingRadius: z.number().min(.05).max(50).optional(), locked: z.boolean().optional() }).strict();
const keepout = z.object({ id: id.optional().describe('Left out on a new keepout: one is made (K1, K2 …)'), name: z.string().min(1).max(120).optional(), layers: z.array(z.enum(PCB_COPPER_LAYERS)).min(1).max(PCB_COPPER_LAYERS.length), polygon, tracks: z.boolean().optional(), vias: z.boolean().optional(), pads: z.boolean().optional(), pours: z.boolean().optional(), locked: z.boolean().optional() }).strict();

/** Saved outlines are editable engineering objects; only the native fill service creates copper. */
export function registerPcbZoneTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const scope = { projectId: z.string().optional(), boardId: z.string().optional() };
  tool('get_pcb_zones', { description: 'Read board-local copper pours and object-specific keepouts. Outlines are not physical copper. fillStatus is current only for exact saved board/footprint/net/copper/rule inputs; stale means the board changed since the regions were last rebuilt — until they are, their last fill stays the board\'s copper (as in Altium and KiCad), so connectivity counts it, but nothing is ordered or trusted from it. rebuild says when KiCad fills them again: manual (only when asked, fill_pcb_zones — the default) or auto (after every change). includeFill returns actual KiCad contours and holes.', input: { boardId: z.string().optional(), includeFill: z.boolean().default(false) } }, (args) => {
    const boardId = boardById(ctx.store.project, args.boardId).id, project = projectForBoard(ctx.store.project, boardId);
    return { projectId: project.id, boardId, zones: project.pcb.zones ?? [], keepouts: project.pcb.keepouts ?? [], fillStatus: pcbZoneFillStatus(ctx.store.project, ctx.store.lookup, boardId), rebuild: pcbRegionsRebuildAutomatically(project.pcb) ? 'auto' : 'manual', ...(args.includeFill ? { fill: project.pcb.zoneFill ?? null } : {}) };
  });
  // A new region without an id gets the next free one; a net is found by its id or, failing that, by its name (brief 170).
  const regions = (boardId?: string) => projectForBoard(ctx.store.project, boardById(ctx.store.project, boardId).id).pcb;
  const nextId = (prefix: string, taken: { id: string }[]) => { let n = 1; while (taken.some((item) => item.id === prefix + n)) n++; return prefix + n; };
  const netOf = (value: string) => ctx.store.project.nets.some((net) => net.id === value) ? value : ctx.store.project.nets.find((net) => net.name === value)?.id ?? value;
  tool('set_pcb_zone', { description: 'Create or replace a net-assigned polygon copper pour. Board mm, +Y down; outer boundary and optional closed cutouts. netId is the net\'s id (list_nets) or its name. Leave id out to create a new pour (the answer gives its id). Native refill is required after edits (fill_pcb_zones). expected:null creates only; pass the previous complete zone for guarded edits. Locked zones must be explicitly unlocked.', write: true, input: { ...scope, zone, expected: zone.nullable().optional() } }, (args) => {
    const zones = regions(args.boardId).zones ?? [], made = args.zone.id ?? nextId('Z', zones);
    return run({ type: 'pcb.zone.set', ...args, zone: { ...args.zone, id: made, netId: netOf(args.zone.netId) }, ...(args.zone.id ? {} : { expected: null }) } as Command);
  });
  tool('set_pcb_keepout', { description: 'Create or replace a board-local rule area with explicit enabled copper layers. Independently prohibit tracks, vias, pads and/or pours — each left out is prohibited, as in KiCad\'s own rule area; set it false to allow it. At least one prohibition is required. Native routing/filling and DRC share these restrictions. Leave id out to create a new keepout. expected:null creates only; pass the complete previous object for guarded edits.', write: true, input: { ...scope, keepout, expected: keepout.nullable().optional() } }, (args) => {
    const keepouts = regions(args.boardId).keepouts ?? [];
    return run({ type: 'pcb.keepout.set', ...args, keepout: { ...args.keepout, id: args.keepout.id ?? nextId('K', keepouts) }, ...(args.keepout.id ? {} : { expected: null }) } as Command);
  });
  tool('remove_pcb_zone', { description: 'Remove a copper pour outline and invalidate its fill. Locks and optional expected object prevent accidental/stale removal; one Undo restores it.', write: true, input: { ...scope, id, expected: zone.optional() } }, (args) => run({ type: 'pcb.zone.remove', ...args } as Command));
  tool('remove_pcb_keepout', { description: 'Remove a keepout rule area. Locks and optional expected object protect it; all affected zone fills become stale.', write: true, input: { ...scope, id, expected: keepout.optional() } }, (args) => run({ type: 'pcb.keepout.remove', ...args } as Command));
  tool('set_pcb_region_rebuild', { description: 'Choose when KiCad fills this board\'s regions (copper pours, their teardrops) again (brief 158). manual — the default, as in Altium: an edit of copper is checked against the board as it stands and the regions keep their last fill, marked out of date, until fill_pcb_zones rebuilds them; edits stay quick. auto: every routed or edited path is filled around before it is stored, and any other change that leaves the regions out of date is rebuilt in the background. One Undo step.', write: true, input: { ...scope, mode: z.enum(['manual', 'auto']) } }, (args) => run({ type: 'pcb.regions.rebuild', ...args } as Command));
  tool('set_pcb_zone_lock', { description: 'Lock/unlock a copper pour outline and settings without blocking native refill.', write: true, input: { ...scope, id, locked: z.boolean(), expected: zone.optional() } }, (args) => run({ type: 'pcb.zone.lock', ...args } as Command));
  tool('set_pcb_keepout_lock', { description: 'Lock/unlock a keepout boundary and restrictions.', write: true, input: { ...scope, id, locked: z.boolean(), expected: keepout.optional() } }, (args) => run({ type: 'pcb.keepout.lock', ...args } as Command));
  if (ctx.zones) {
    const service = ctx.zones;
    tool('get_pcb_zone_engine_status', { description: 'Report actual availability of the pinned KiCad 10.0.8 CLI and matching native zone runtime.' }, () => service.status());
    tool('fill_pcb_zones', { description: 'Rebuild the regions: start actual KiCad filling of all pours and keepouts on an immutable board snapshot. While the board rebuilds its regions only when asked (set_pcb_region_rebuild, the default), call this after editing copper, placements or regions and before trusting connectivity, checking or ordering. Returns a job immediately; poll get_pcb_zone_fill_job. Native thermal relief, priorities, island removal and clearance produce real contours/holes. Only an unchanged source commits once with Undo; findings remain visible. This does not approve fabrication.', write: true, input: scope }, (args) => service.start(args, 'mcp'));
    tool('get_pcb_zone_fill_job', { description: 'Read running/completed/failed/cancelled native fill, source/stale status, actual filled contours and native findings. A completed job is separate from a passing DRC.', input: { id: z.string() } }, (args) => service.job(args.id));
    tool('cancel_pcb_zone_fill', { description: 'Cancel a running native refill without changing any saved copper or outline.', write: true, input: { id: z.string() } }, (args) => service.cancel(args.id));
  }
}
