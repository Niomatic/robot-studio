import { boardLayout, projectForBoard } from './boards';
import { PCB_COPPER_LAYERS, pcbConfiguration, type PcbCopperLayer } from './pcbConfiguration';
import type { Project } from './types';
import type { PcbRouteMode } from './pcbRouteGeometry';
import type { NativeRouteMode, PcbRoutingBehavior } from './pcbNativeRouting';
import { PCB_GRAPHIC_KINDS, PCB_GRAPHIC_LAYERS, type PcbGraphicKind, type PcbGraphicLayer } from './pcbGraphics';

export const PCB_ROUTE_OPERATIONS = ['single', 'differential', 'tune-length', 'tune-pair', 'tune-skew'] as const;

/**
 * Any layer of the board: copper, silkscreen, mask, the fabrication drawing, or one of its two mechanical layers — its outline
 * (KiCad's Edge.Cuts, brief 161) and what is drilled through it (brief 164).
 */
export type PcbLayerKey = PcbCopperLayer | PcbGraphicLayer | 'outline' | 'drill';

/** What a click can pick on the 2D board, as Altium's selection filter: the kinds left out are drawn, a click goes through them. */
export const PCB_PICK_KINDS = ['components', 'tracks', 'vias', 'pads', 'regions', 'graphics', 'holes'] as const;
export type PcbPickKind = typeof PCB_PICK_KINDS[number];

export interface PcbViewSettings {
  mode: '2d' | '3d';
  /**
   * The one layer selected (brief 162), as Altium has one current layer: what the layer list and the status strip mark,
   * and whose own settings the layer panel shows. A copper layer is also the one routed on; another is the one drawn on.
   */
  currentLayer: PcbLayerKey;
  activeLayer: PcbCopperLayer;
  hiddenLayers: PcbCopperLayer[];
  showRatsnest: boolean;
  showReferences: boolean;
  showComponents: boolean;
  showCopper: boolean;
  showHoles: boolean;
  showPadLabels: boolean;
  /** The current layer alone, drawn as it is; every other layer grey and out of reach (brief 163). */
  singleLayer: boolean;
  /** The board's outline (Edge.Cuts) not drawn (brief 163); it is still cut. */
  outlineHidden: boolean;
  /** The current layer drawn as it is and every other one faded toward grey, still picked (brief 167) — KiCad's high contrast. */
  dimOthers: boolean;
  focusedNetId: string | null;
  xray: boolean;
  /** The 3D board drawn as a rendered picture (brief 160): studio light, soft shadows, a lacquered mask, no review artwork. */
  realistic: boolean;
  view: 'isometric' | 'top' | 'bottom';
  routeMode: PcbRouteMode;
  routeWidth: number | null;
  routeGrid: number;
  routeViaLayer: PcbCopperLayer;
  routeAlternate: boolean;
  routeBehavior: PcbRoutingBehavior;
  routeOperation: NativeRouteMode;
  routePairId: string | null;
  routeTarget: number | null;
  routeTolerance: number;
  routeSpacing: number;
  routeMinAmplitude: number;
  routeMaxAmplitude: number;
  routingPanel: 'route' | 'pairs' | 'tuning' | null;
  zoneTool: 'pour' | 'keepout' | null;
  zonesPanel: boolean;
  selectedRegion: { kind: 'zone' | 'keepout'; id: string } | null;
  /** The silkscreen and mask (brief 155): which are hidden, which new graphics go on, the drawing tool, the panel, the graphic selected. */
  hiddenGraphicLayers: PcbGraphicLayer[];
  graphicLayer: PcbGraphicLayer;
  graphicTool: PcbGraphicKind | null;
  graphicsPanel: boolean;
  selectedGraphic: string | null;
  /** The kinds a click on the 2D board does not pick (the selection filter); none by default. */
  unpickable: PcbPickKind[];
}
export const DEFAULT_PCB_VIEW: PcbViewSettings = { mode: '2d', currentLayer: 'top', activeLayer: 'top', hiddenLayers: [], showRatsnest: true, showReferences: true, showComponents: true, showCopper: true, showHoles: true, showPadLabels: false, singleLayer: false, outlineHidden: false, dimOthers: true, focusedNetId: null, xray: false, realistic: false, view: 'isometric', routeMode: '45', routeWidth: null, routeGrid: .25, routeViaLayer: 'bottom', routeAlternate: false, routeBehavior: 'shove', routeOperation: 'single', routePairId: null, routeTarget: null, routeTolerance: .1, routeSpacing: .6, routeMinAmplitude: .5, routeMaxAmplitude: 10, routingPanel: null, zoneTool: null, zonesPanel: false, selectedRegion: null, hiddenGraphicLayers: [], graphicLayer: 'top-silk', graphicTool: null, graphicsPanel: false, selectedGraphic: null, unpickable: [] };

/** A board switch clips only drawing preferences; it never changes the board itself. */
export function pcbViewState(project: Project, input?: Partial<PcbViewSettings>, patch?: Partial<PcbViewSettings>, boardId?: string): PcbViewSettings {
  const layers = pcbConfiguration(boardLayout(project, boardId)).copperLayers;
  const pcb = boardLayout(project, boardId);
  const hasRegion = (region: PcbViewSettings['selectedRegion']) => region === null || (region.kind === 'zone' ? pcb.zones : pcb.keepouts)?.some((item) => item.id === region.id);
  const nets = new Set(projectForBoard(project, boardId).nets.map((net) => net.id));
  if (patch !== undefined) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some((key) => !Object.hasOwn(DEFAULT_PCB_VIEW, key))) throw new Error('PCB view contains unsupported settings.');
    if (patch.mode !== undefined && patch.mode !== '2d' && patch.mode !== '3d') throw new Error('PCB view mode must be 2d or 3d.');
    if (patch.view !== undefined && !['isometric', 'top', 'bottom'].includes(patch.view)) throw new Error('Unsupported PCB camera preset.');
    if (patch.activeLayer !== undefined && !layers.includes(patch.activeLayer)) throw new Error(`PCB layer ${patch.activeLayer} is not enabled on this board.`);
    if (patch.currentLayer !== undefined && !(layers as string[]).includes(patch.currentLayer) && !(PCB_GRAPHIC_LAYERS as readonly string[]).includes(patch.currentLayer) && patch.currentLayer !== 'outline' && patch.currentLayer !== 'drill') throw new Error(`The current layer must be a copper layer of this board (${layers.join(', ')}), ${PCB_GRAPHIC_LAYERS.join(', ')}, outline or drill.`);
    if (patch.hiddenLayers !== undefined && (!Array.isArray(patch.hiddenLayers) || patch.hiddenLayers.length > 6 || patch.hiddenLayers.some((layer) => !PCB_COPPER_LAYERS.includes(layer)))) throw new Error('Hidden PCB layers must name supported copper layers.');
    for (const key of ['showRatsnest', 'showReferences', 'showComponents', 'showCopper', 'showHoles', 'showPadLabels', 'singleLayer', 'outlineHidden', 'dimOthers', 'xray', 'realistic', 'routeAlternate', 'zonesPanel', 'graphicsPanel'] as const) if (patch[key] !== undefined && typeof patch[key] !== 'boolean') throw new Error(`PCB ${key} must be a boolean.`);
    if (patch.zoneTool !== undefined && patch.zoneTool !== null && !['pour', 'keepout'].includes(patch.zoneTool)) throw new Error('PCB zone tool must be pour, keepout or null.');
    if (patch.hiddenGraphicLayers !== undefined && (!Array.isArray(patch.hiddenGraphicLayers) || patch.hiddenGraphicLayers.length > PCB_GRAPHIC_LAYERS.length || patch.hiddenGraphicLayers.some((layer) => !PCB_GRAPHIC_LAYERS.includes(layer)))) throw new Error(`Hidden silkscreen, mask and drawing layers must be ${PCB_GRAPHIC_LAYERS.join(', ')}.`);
    if (patch.graphicLayer !== undefined && !PCB_GRAPHIC_LAYERS.includes(patch.graphicLayer)) throw new Error(`The layer drawn on must be ${PCB_GRAPHIC_LAYERS.join(', ')}.`);
    if (patch.graphicTool !== undefined && patch.graphicTool !== null && !PCB_GRAPHIC_KINDS.includes(patch.graphicTool)) throw new Error('The drawing tool must be line, rect, circle, polygon, text or null.');
    if (patch.selectedGraphic !== undefined && patch.selectedGraphic !== null && (typeof patch.selectedGraphic !== 'string' || !pcb.graphics?.some((item) => item.id === patch.selectedGraphic))) throw new Error('Choose a silkscreen or mask graphic on the current PCB.');
    if (patch.selectedRegion !== undefined && patch.selectedRegion !== null && (typeof patch.selectedRegion !== 'object' || Array.isArray(patch.selectedRegion) || Object.keys(patch.selectedRegion).some((key) => !['kind', 'id'].includes(key)) || !['zone', 'keepout'].includes(patch.selectedRegion.kind) || typeof patch.selectedRegion.id !== 'string' || !patch.selectedRegion.id.length || patch.selectedRegion.id.length > 100)) throw new Error('PCB region selection must identify a zone or keepout, or be null.');
    if (patch.selectedRegion !== undefined && !hasRegion(patch.selectedRegion)) throw new Error('Choose a region on the current PCB.');
    if (patch.routeMode !== undefined && !['45', 'orthogonal', 'free'].includes(patch.routeMode)) throw new Error('PCB route mode must be 45, orthogonal or free.');
    if (patch.routeBehavior !== undefined && !['shove', 'walkaround', 'highlight'].includes(patch.routeBehavior)) throw new Error('PCB route behavior must be shove, walkaround or highlight.');
    if (patch.routingPanel !== undefined && patch.routingPanel !== null && !['route', 'pairs', 'tuning'].includes(patch.routingPanel)) throw new Error('Unknown PCB routing panel.');
    if (patch.routeOperation !== undefined && !PCB_ROUTE_OPERATIONS.includes(patch.routeOperation)) throw new Error('Unsupported native PCB routing operation.');
    if (patch.routePairId !== undefined && patch.routePairId !== null && (typeof patch.routePairId !== 'string' || !boardLayout(project, boardId).routing?.pairs.some((pair) => pair.id === patch.routePairId))) throw new Error('Choose a differential pair on this board.');
    if (patch.routeTarget !== undefined && patch.routeTarget !== null && (!Number.isFinite(patch.routeTarget) || Math.abs(patch.routeTarget) > 100000)) throw new Error('Routing target must be a finite length in mm.');
    for (const key of ['routeTolerance', 'routeSpacing', 'routeMinAmplitude', 'routeMaxAmplitude'] as const) if (patch[key] !== undefined && (!Number.isFinite(patch[key]) || patch[key] < .001 || patch[key] > 1000)) throw new Error(`PCB ${key} must be 0.001–1000 mm.`);
    if (patch.routeWidth !== undefined && patch.routeWidth !== null && (!Number.isFinite(patch.routeWidth) || patch.routeWidth < .1 || patch.routeWidth > 10)) throw new Error('PCB route width must be null (net rule) or 0.1–10 mm.');
    if (patch.routeGrid !== undefined && (!Number.isFinite(patch.routeGrid) || patch.routeGrid < .01 || patch.routeGrid > 10)) throw new Error('PCB route grid must be 0.01–10 mm.');
    if (patch.routeViaLayer !== undefined && !layers.includes(patch.routeViaLayer)) throw new Error('PCB via target must be an enabled copper layer.');
    if (patch.unpickable !== undefined && (!Array.isArray(patch.unpickable) || patch.unpickable.some((kind) => !PCB_PICK_KINDS.includes(kind)))) throw new Error(`What a click does not pick must be among ${PCB_PICK_KINDS.join(', ')}.`);
    if (patch.focusedNetId !== undefined && patch.focusedNetId !== null && (typeof patch.focusedNetId !== 'string' || !nets.has(patch.focusedNetId))) throw new Error('PCB focusedNetId must be a net ID on this board or null.');
  }
  const view = { ...DEFAULT_PCB_VIEW, ...input, ...patch };
  view.activeLayer = layers.includes(view.activeLayer) ? view.activeLayer : 'top';
  // Choosing the layer routed on, or drawn on, makes it the current one, unless the same change names another.
  if (patch?.currentLayer === undefined && patch?.activeLayer !== undefined) view.currentLayer = view.activeLayer;
  else if (patch?.currentLayer === undefined && patch?.graphicLayer !== undefined) view.currentLayer = patch.graphicLayer;
  if (patch?.currentLayer !== undefined && (layers as string[]).includes(patch.currentLayer)) view.activeLayer = patch.currentLayer as PcbCopperLayer;
  if (patch?.currentLayer !== undefined && (PCB_GRAPHIC_LAYERS as readonly string[]).includes(patch.currentLayer)) view.graphicLayer = patch.currentLayer as PcbGraphicLayer;
  if (!(layers as string[]).includes(view.currentLayer) && !(PCB_GRAPHIC_LAYERS as readonly string[]).includes(view.currentLayer) && view.currentLayer !== 'outline' && view.currentLayer !== 'drill') view.currentLayer = view.activeLayer;
  if (!layers.includes(view.routeViaLayer) || view.routeViaLayer === view.activeLayer) view.routeViaLayer = layers.find((layer) => layer !== view.activeLayer) ?? view.activeLayer;
  view.hiddenLayers = [...new Set(view.hiddenLayers)].filter((layer) => layers.includes(layer));
  view.focusedNetId = typeof view.focusedNetId === 'string' && nets.has(view.focusedNetId) ? view.focusedNetId : null;
  view.routePairId = boardLayout(project, boardId).routing?.pairs.some((pair) => pair.id === view.routePairId) ? view.routePairId : null;
  if (!hasRegion(view.selectedRegion)) view.selectedRegion = null;
  view.hiddenGraphicLayers = [...new Set(view.hiddenGraphicLayers ?? [])].filter((layer) => PCB_GRAPHIC_LAYERS.includes(layer));
  if (!PCB_GRAPHIC_LAYERS.includes(view.graphicLayer)) view.graphicLayer = 'top-silk';
  if (!pcb.graphics?.some((item) => item.id === view.selectedGraphic)) view.selectedGraphic = null;
  view.unpickable = PCB_PICK_KINDS.filter((kind) => Array.isArray(view.unpickable) && view.unpickable.includes(kind));
  return view;
}
