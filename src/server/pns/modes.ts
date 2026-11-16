import { z } from 'zod';
import { normalizePcbRoutingRules, validatePcbRoutingReferences } from '@core/pcbRoutingRules';
import type { NativeRouteMode, NativeRouteTuning } from '@core/pcbNativeRouting';
import type { Project } from '@core/types';
import { lengthToNm, toNm, type PnsActiveRoute, type PnsSnapshot, type PnsTuning } from './contract';
import { nativePairDrcRules } from './rules';

export const pnsModes = ['single', 'differential', 'tune-length', 'tune-pair', 'tune-skew'] as const;
export const tuningSchema = z.object({ target: z.number().finite(), tolerance: z.number().min(0).max(2147.483647), spacing: z.number().positive().max(1000), minAmplitude: z.number().min(0).max(1000), maxAmplitude: z.number().positive().max(1000) }).strict();
export const isTuning = (mode: NativeRouteMode) => mode.startsWith('tune-');
export const isPaired = (mode: NativeRouteMode) => mode === 'differential' || mode === 'tune-pair' || mode === 'tune-skew';

/** Native KiCad MEANDER_SETTINGS shape defaults; the electrical target must still be explicit. */
export function resolveTuning(mode: NativeRouteMode, value: Partial<NativeRouteTuning>, saved?: { target: number; tolerance: number }): PnsTuning {
  const parsed = tuningSchema.parse({ tolerance: .1, spacing: .6, minAmplitude: .2, maxAmplitude: 1, ...(saved ? { target: saved.target, tolerance: saved.tolerance } : {}), ...value });
  if (parsed.maxAmplitude < parsed.minAmplitude) throw new Error('Maximum tuning amplitude must be at least the minimum amplitude.');
  if (mode !== 'tune-skew' && parsed.target < 0) throw new Error('A trace length target cannot be negative.');
  if (mode === 'tune-skew') { toNm(parsed.target - parsed.tolerance); toNm(parsed.target + parsed.tolerance); }
  return { targetNm: mode === 'tune-skew' ? toNm(parsed.target) : lengthToNm(parsed.target), toleranceNm: toNm(parsed.tolerance), spacingNm: toNm(parsed.spacing), minAmplitudeNm: toNm(parsed.minAmplitude), maxAmplitudeNm: toNm(parsed.maxAmplitude) };
}

export function resolvePnsMode(project: Project, board: PnsSnapshot, args: { mode?: NativeRouteMode; pairId?: string; netId: string; width?: number; anchorId?: string; tuning?: Partial<NativeRouteTuning> }): PnsActiveRoute {
  const mode = args.mode ?? 'single', rules = normalizePcbRoutingRules(project.pcb.routing ?? {});
  validatePcbRoutingReferences(rules, project.nets.map((net) => net.id));
  const net = board.nets.find((net) => net.id === args.netId);
  if (!net) throw new Error('The native routing net is not on this board.');
  const pair = isPaired(mode) ? rules.pairs.find((pair) => pair.id === args.pairId) : undefined;
  if (isPaired(mode) && (!pair || args.netId !== pair.positiveNetId && args.netId !== pair.negativeNetId)) throw new Error('Choose a saved differential pair and start on one of its actual member nets.');
  if (pair) nativePairDrcRules(project);
  const trace = board.traces.find((trace) => trace.id === args.anchorId);
  if (isTuning(mode) && (!trace || trace.netId !== args.netId)) throw new Error('Start native length or skew tuning on an existing trace of the selected net.');
  const netIds = pair ? [pair.positiveNetId, pair.negativeNetId] : [args.netId];
  if (netIds.some((id) => !board.nets.some((net) => net.id === id))) throw new Error('Both selected differential-pair members must be placed on this board.');
  const widthNm = isTuning(mode) ? trace!.widthNm : pair ? toNm(pair.width) : args.width === undefined ? net.preferredWidthNm ?? net.minWidthNm : toNm(args.width);
  if (!isTuning(mode) && netIds.some((id) => { const member = board.nets.find((net) => net.id === id)!; return widthNm < member.minWidthNm || widthNm > (member.maxWidthNm ?? 10000000); })) throw new Error('Native routing width is outside a member net minimum or maximum.');
  const pairTarget = pair && rules.pairTargets.find((target) => target.pairId === pair.id);
  const saved = mode === 'tune-length' ? rules.lengthTargets.find((target) => target.netId === args.netId) : mode === 'tune-pair' ? pairTarget?.length : mode === 'tune-skew' ? pairTarget?.skew : undefined;
  return { mode, netIds, widthNm, ...(pair ? { pair: { positiveNetId: pair.positiveNetId, negativeNetId: pair.negativeNetId, gapNm: toNm(pair.gap), viaGapNm: toNm(pair.viaGap) } } : {}), ...(isTuning(mode) ? { tuning: resolveTuning(mode, args.tuning ?? {}, saved) } : {}) };
}
