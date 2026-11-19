import { formatPcbLength, type PcbUnits } from '@core/pcbUnits';
import type { Project } from '@core/types';
import { boardLayerName } from './layerPresentation';

/**
 * Select similar (Altium's Find Similar Objects): from one track, via or component, every one of its kind that shares a property —
 * a track's net, width or layer, a via's net or size, a component's module or side. Pure: the choices, each with what it takes.
 * The selection it makes is one, as an area's is: deleted together, or looked at.
 */
export interface SimilarChoice { key: string; label: string; ids: string[] }

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

export function similarCopper(project: Project, id: string, units: PcbUnits): SimilarChoice[] {
  const { traces, vias } = project.pcb, net = (netId: string) => project.nets.find((item) => item.id === netId)?.name ?? netId;
  const trace = traces.find((item) => item.id === id);
  if (trace) {
    const ofNet = traces.filter((item) => item.netId === trace.netId), layer = boardLayerName(trace.layer);
    return [
      { key: 'net', label: `Tracks of ${net(trace.netId)}`, ids: ofNet.map((item) => item.id) },
      { key: 'net-layer', label: `Tracks of ${net(trace.netId)} on ${layer}`, ids: ofNet.filter((item) => item.layer === trace.layer).map((item) => item.id) },
      { key: 'width', label: `Tracks ${formatPcbLength(trace.width, units)} wide`, ids: traces.filter((item) => near(item.width, trace.width)).map((item) => item.id) },
      { key: 'layer', label: `Tracks on ${layer}`, ids: traces.filter((item) => item.layer === trace.layer).map((item) => item.id) },
    ];
  }
  const via = vias.find((item) => item.id === id);
  if (!via) return [];
  return [
    { key: 'net', label: `Vias of ${net(via.netId)}`, ids: vias.filter((item) => item.netId === via.netId).map((item) => item.id) },
    { key: 'size', label: `Vias Ø${formatPcbLength(via.diameter, units)} / ${formatPcbLength(via.drill, units)}`, ids: vias.filter((item) => near(item.diameter, via.diameter) && near(item.drill, via.drill)).map((item) => item.id) },
    { key: 'net-copper', label: `Tracks and vias of ${net(via.netId)}`, ids: [...traces.filter((item) => item.netId === via.netId).map((item) => item.id), ...vias.filter((item) => item.netId === via.netId).map((item) => item.id)] },
  ];
}

export function similarParts(project: Project, id: string, moduleName: (moduleId: string) => string): SimilarChoice[] {
  const placements = project.pcb.placements, part = project.parts.find((item) => item.id === id), at = placements[id];
  if (!part || !at) return [];
  const placed = project.parts.filter((item) => placements[item.id]);
  return [
    { key: 'module', label: `Components of ${moduleName(part.moduleId)}`, ids: placed.filter((item) => item.moduleId === part.moduleId).map((item) => item.id) },
    { key: 'side', label: `Components on the ${at.side}`, ids: placed.filter((item) => placements[item.id].side === at.side).map((item) => item.id) },
    { key: 'locked', label: at.locked ? 'Locked components' : 'Free components', ids: placed.filter((item) => !!placements[item.id].locked === !!at.locked).map((item) => item.id) },
  ];
}
