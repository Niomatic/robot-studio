import { boardLayout, projectForBoard } from './boards';
import { PCB_COPPER_LAYERS, pcbConfiguration, type PcbCopperLayer } from './pcbConfiguration';
import type { Project } from './types';

export interface PcbViewSettings {
  mode: '2d' | '3d';
  activeLayer: PcbCopperLayer;
  hiddenLayers: PcbCopperLayer[];
  showRatsnest: boolean;
  showReferences: boolean;
  showComponents: boolean;
  showCopper: boolean;
  showHoles: boolean;
  showPadLabels: boolean;
  singleLayer: boolean;
  focusedNetId: string | null;
  xray: boolean;
  view: 'isometric' | 'top' | 'bottom';
}
export const DEFAULT_PCB_VIEW: PcbViewSettings = { mode: '2d', activeLayer: 'top', hiddenLayers: [], showRatsnest: true, showReferences: true, showComponents: true, showCopper: true, showHoles: true, showPadLabels: false, singleLayer: false, focusedNetId: null, xray: false, view: 'isometric' };

/** A board switch clips only drawing preferences; it never changes the board itself. */
export function pcbViewState(project: Project, input?: Partial<PcbViewSettings>, patch?: Partial<PcbViewSettings>, boardId?: string): PcbViewSettings {
  const layers = pcbConfiguration(boardLayout(project, boardId)).copperLayers;
  const nets = new Set(projectForBoard(project, boardId).nets.map((net) => net.id));
  if (patch !== undefined) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some((key) => !Object.hasOwn(DEFAULT_PCB_VIEW, key))) throw new Error('PCB view contains unsupported settings.');
    if (patch.mode !== undefined && patch.mode !== '2d' && patch.mode !== '3d') throw new Error('PCB view mode must be 2d or 3d.');
    if (patch.view !== undefined && !['isometric', 'top', 'bottom'].includes(patch.view)) throw new Error('Unsupported PCB camera preset.');
    if (patch.activeLayer !== undefined && !layers.includes(patch.activeLayer)) throw new Error(`PCB layer ${patch.activeLayer} is not enabled on this board.`);
    if (patch.hiddenLayers !== undefined && (!Array.isArray(patch.hiddenLayers) || patch.hiddenLayers.length > 6 || patch.hiddenLayers.some((layer) => !PCB_COPPER_LAYERS.includes(layer)))) throw new Error('Hidden PCB layers must name supported copper layers.');
    for (const key of ['showRatsnest', 'showReferences', 'showComponents', 'showCopper', 'showHoles', 'showPadLabels', 'singleLayer', 'xray'] as const) if (patch[key] !== undefined && typeof patch[key] !== 'boolean') throw new Error(`PCB ${key} must be a boolean.`);
    if (patch.focusedNetId !== undefined && patch.focusedNetId !== null && (typeof patch.focusedNetId !== 'string' || !nets.has(patch.focusedNetId))) throw new Error('PCB focusedNetId must be a net ID on this board or null.');
  }
  const view = { ...DEFAULT_PCB_VIEW, ...input, ...patch };
  view.activeLayer = layers.includes(view.activeLayer) ? view.activeLayer : 'top';
  view.hiddenLayers = [...new Set(view.hiddenLayers)].filter((layer) => layers.includes(layer));
  view.focusedNetId = typeof view.focusedNetId === 'string' && nets.has(view.focusedNetId) ? view.focusedNetId : null;
  return view;
}
