import { pcbNetRules } from '@core/pcbNetRules';
import type { NativeRouteMode, NativeRouteTuning } from '@core/pcbNativeRouting';
import type { PcbViewSettings } from '@core/pcbView';
import type { ModuleLookup, Project } from '@core/types';

/** A saved pair is engineering data; selecting a mode never invents a partner net. */
export function nativeRouteIntent(project: Project, lookup: ModuleLookup, view: PcbViewSettings, netId: string, anchorId: string) {
  const net = project.nets.find((net) => net.id === netId);
  if (!net) throw new Error('Choose connected copper on this board.');
  const mode: NativeRouteMode = view.routeOperation, tuningMode = mode.startsWith('tune-');
  const rules = pcbNetRules(project, lookup, netId), routing = project.pcb.routing;
  const paired = mode === 'differential' || mode === 'tune-pair' || mode === 'tune-skew';
  const pair = paired ? routing?.pairs.find((pair) => view.routePairId ? pair.id === view.routePairId : [pair.positiveNetId, pair.negativeNetId].includes(netId)) : undefined;
  if (paired && (!pair || ![pair.positiveNetId, pair.negativeNetId].includes(netId))) throw new Error('Define or select a differential pair in Routing settings, then click one of its tracks or pads.');
  const trace = project.pcb.traces.find((trace) => trace.id === anchorId || anchorId.startsWith(trace.id + ':'));
  if (tuningMode && !trace) throw new Error('Click an existing copper track to tune its length.');
  const savedTarget = mode === 'tune-length' ? routing?.lengthTargets.find((target) => target.netId === netId)
    : routing?.pairTargets.find((target) => target.pairId === pair?.id)?.[mode === 'tune-skew' ? 'skew' : 'length'];
  const target = view.routeTarget ?? savedTarget?.target;
  if (tuningMode && (target === undefined || mode !== 'tune-skew' && target <= 0)) throw new Error('Set a target in Routing settings before tuning.');
  const tuning: NativeRouteTuning | undefined = tuningMode ? { target: target!, tolerance: view.routeTarget === null && savedTarget ? savedTarget.tolerance : view.routeTolerance, spacing: view.routeSpacing, minAmplitude: view.routeMinAmplitude, maxAmplitude: view.routeMaxAmplitude } : undefined;
  if (tuning && tuning.maxAmplitude < tuning.minAmplitude) throw new Error('Maximum meander amplitude must be at least its minimum.');
  const width = tuningMode ? trace!.width : pair ? pair.width : view.routeWidth ?? rules.trackWidth;
  if (width < rules.minWidth || width > rules.maxWidth) throw new Error(`${net.name} needs ${rules.minWidth}–${rules.maxWidth} mm track width.`);
  if (tuning && tuning.spacing < width + rules.clearance) throw new Error(`Meander spacing needs at least ${+(width + rules.clearance).toFixed(6)} mm for this track. Change it in Routing settings.`);
  return { mode, tuningMode, width, name: pair?.name ?? net.name, netIds: pair ? [pair.positiveNetId, pair.negativeNetId] : [netId], ...(pair ? { pairId: pair.id } : {}), ...(tuning ? { tuning } : {}) };
}
