import { z } from 'zod';
import { PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
import type { PnsActiveRoute, PnsSnapshot } from './contract';

export const pnsDragSchema = z.object({
  projectId: z.string().optional(), boardId: z.string().optional(),
  anchorId: z.string().min(1).max(1024), at: z.tuple([z.number().finite(), z.number().finite()]),
  layer: z.enum(PCB_COPPER_LAYERS), kind: z.enum(['slide', 'drag']),
  behavior: z.enum(['shove', 'walkaround', 'highlight']).optional(),
}).strict();
export type PnsDragInput = z.input<typeof pnsDragSchema>;

/** Select immutable source copper; only KiCad decides its connected drag geometry. */
export function resolvePnsDrag(board: PnsSnapshot, args: z.infer<typeof pnsDragSchema>) {
  const trace = board.traces.find((item) => item.id === args.anchorId), via = board.vias.find((item) => item.id === args.anchorId);
  if (!trace && !via) throw new Error('Start Drag or Slide on an existing canonical track segment or via.');
  if (via && args.kind === 'slide') throw new Error('Slide is available for track segments; use Drag for a via.');
  if (!board.layers.includes(args.layer) || trace && trace.layer !== args.layer) throw new Error('The copper edit requires its enabled source layer.');
  const free = Boolean(trace && args.kind === 'drag'), behavior = args.behavior ?? (free ? 'highlight' : 'shove');
  if (free && behavior !== 'highlight') throw new Error('Native free-angle Drag uses Highlight collisions; use Slide for shoving.');
  const netId = (trace ?? via)!.netId, net = board.nets.find((item) => item.id === netId)!;
  const active: PnsActiveRoute = { mode: 'single', netIds: [netId], widthNm: trace?.widthNm ?? net.preferredWidthNm ?? net.minWidthNm };
  return { netId, behavior, active };
}
