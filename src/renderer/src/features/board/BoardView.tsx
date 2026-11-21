import { CircuitBoard, Layers2, Scan, Sparkles, X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { boardById, boardLayout, projectBoards, projectForBoard } from '@core/boards';
import { pcbPads, ratsnest, type PcbPad } from '@core/pcb';
import { pcbConfiguration, type PcbCopperLayer } from '@core/pcbConfiguration';
import { pcbTraceAnchor, snapPcbPoint } from '@core/pcbRouteAnchor';
import type { PcbLayerKey, PcbPickKind, PcbViewSettings } from '@core/pcbView';
import type { PcbTrace, PcbVia, Project, Vec2 } from '@core/types';
import { dispatch, request, useApp, useIssues, useLookup } from '@/state/store';
import { useSetting } from '@/state/settings';
import { NET_NAME_PX } from '@core/settings';
import { useSheetView } from '@/ui/useSheetView';
import { ContextMenu } from '@/ui/ContextMenu';
import { boardMenu } from './boardMenu';
import { BoardActions } from './BoardActions';
import { BoardCanvasTools } from './BoardCanvasTools';
import { BoardPlacementLock } from './BoardPlacementLock';
import { BoardContext } from './BoardContext';
import type { PcbDetailsTab } from './details/boardDetailsModel';
import { BoardNavigator } from './BoardNavigator';
import { BoardSheet } from './BoardSheet';
import { BoardRoutingBar, type RoutingSettingsTab } from './BoardRoutingBar';
import { BoardRoutingPanel } from './BoardRoutingPanel';
import { BoardToolbar } from './BoardToolbar';
import { boardCamera, boardDrawingBounds } from './boardCamera';
import { boardFocusBounds, revealView, type BoardFocus } from './boardFocus';
import { Spotlight } from '@/ui/Spotlight';
import { placementEditConflict } from './boardEditSource';
import { boardLayerColor, boardLayerColorVariables, boardLayerName } from './layerPresentation';
import { useFootprintDrag } from './useFootprintDrag';
import { useBoardRouting } from './useBoardRouting';
import { pcbUnits, pcbUnitLabel, formatPcbValue, formatPcbLength } from '@core/pcbUnits';
import { useNativeCopperDrag, type CopperGesture } from './useNativeCopperDrag';
import { useCopperPress } from './useCopperPress';
import { copperNear, slideAnchor, type CopperHandle } from './copperHandles';
import { BoardCopperEditBar } from './BoardCopperEditBar';
import { useBoardZones } from './useBoardZones';
import { BoardZonesMenu } from './BoardZonesMenu';
import { BoardZonesPanel } from './BoardZonesPanel';
import { BoardZonesDraft, BoardZonesDrawingBar } from './BoardZonesDraft';
import { regionById } from './boardZoneDraft';
import { boardZoneFillDisplay } from './boardZoneFill';
import { BoardRegionsBar } from './BoardRegionsBar';
import { regionAt, type RegionRef } from './boardRegionPick';
import { AddTestPointDialog, AddViaDialog, MountingHoleDialog } from './dialogs/BoardAddDialogs';
import { BoardMeasure } from './BoardMeasure';
import { measurePoint, type MeasurePoint } from './measureModel';
import type { PcbMountingHole } from '@core/pcbConfiguration';
import { RegionDetails } from './details/RegionDetails';
import { BoardDrcPanel, type DrcFilter } from './drc/BoardDrcPanel';
import { BoardViolations } from './drc/BoardViolations';
import { shownViolations, violationBox } from './drc/drcOverlayModel';
import { NetHoverStyle, endHover } from './netHover';
import { PickFilter } from './PickFilter';
import { drcSourceKey, type PcbDrcViolation } from '@core/pcbDrc';
import { BoardNameDialog } from './dialogs/BoardNameDialog';
import { BoardSetupDialog, type BoardSetupTab } from './dialogs/BoardSetupDialog';
import { ManufactureDialog } from './dialogs/ManufactureDialog';
import './board.css';
import './dialogs/boardDialogs.css';
import { BackgroundWork } from '@/shell/BackgroundWork';
import { NO_FINDINGS, useStable } from '@/ui/stable';
import { PCB_GRAPHIC_LAYERS, describePcbGraphic, pcbMask, type PcbGraphic, type PcbGraphicLayer } from '@core/pcbGraphics';
import { useBoardGraphics } from './graphics/useBoardGraphics';
import { BoardGraphicsArtwork } from './graphics/BoardGraphicsArtwork';
import { BoardLayerPanel } from './layers/BoardLayerPanel';
import { LayerMenu } from './layers/LayerMenu';
import { focusLayerOf, isCopperLayer, maskShown, otherClass, singleLayerOf } from './layers/layerView';
import { BoardMaskOpenings } from './graphics/BoardMaskOpenings';
import { BoardHoles } from './holes/BoardHoles';
import { BoardNetLabels } from './labels/BoardNetLabels';
import { drillHoles } from './holes/drillModel';
import { useBoardHoles } from './holes/useBoardHoles';
import { holeMuted } from './layers/layerView';
import { BoardOutlineHandles } from './outline/BoardOutlineHandles';
import { useBoardOutline } from './outline/useBoardOutline';
import { BoardGraphicsDrawingBar } from './graphics/BoardGraphicsDrawingBar';
import { GRAPHIC_LAYER_SHORT, graphicLayerColor } from './graphics/graphicsModel';
import { BoardRuleAreas } from './BoardRuleAreas';
import { copperInBox, partsInBox } from './boardBoxSelect';
import { similarCopper, similarParts, type SimilarChoice } from './similar';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { copperTarget, useAnnotatePlace } from '@/features/annotate/targets';

const NO_GRAPHICS: PcbGraphic[] = [];
const Pcb3D = lazy(() => import('./three/Pcb3D').then((module) => ({ default: module.Pcb3D })));
type Dialog = { kind: 'setup'; tab: BoardSetupTab } | { kind: 'name'; boardId?: string } | { kind: 'manufacture'; tab: 'drc' | 'fabrication' | 'model' };

/** Every selected board is one document shared by 2D design, 3D review and native output. */
/** No tracks or vias in a box selection: one stable value, so the memoized sheet is not drawn again for nothing. */
const NO_IDS: string[] = [];
const NO_SIMILAR: SimilarChoice[] = [];

export function BoardView() {
  const source = useApp((state) => state.project)!, selected = useApp((state) => state.boardId);
  const boardId = projectBoards(source).some((board) => board.id === selected) ? selected! : boardById(source).id;
  return <BoardEditor key={source.id + ':' + boardId} source={source} boardId={boardId} />;
}

function BoardEditor({ source, boardId }: { source: Project; boardId: string }) {
  // From how many screen pixels net names are written on the copper: the person's setting (brief 180).
  const netNames = useSetting('pcb.netNames');
  const lookup = useLookup(), allIssues = useIssues();
  const checksPending = useApp((state) => !state.diagnostics || state.diagnostics.rev !== state.revision || state.diagnostics.pending || state.diagnostics.motionPending);
  const view = useApp((state) => state.pcbView), changeView = useApp((state) => state.setPcbView);
  const selection = useApp((state) => state.selection), select = useApp((state) => state.select), setBoardId = useApp((state) => state.setBoardId);
  const project = useMemo(() => projectForBoard(source, boardId), [source, boardId]);
  const { pcb } = project, config = pcbConfiguration(pcb), remembered = boardCamera(source.id, boardId);
  const sheet = useSheetView(remembered, { min: .05, max: 80 });
  const [tool, setTool] = useState<'select' | 'route' | CopperGesture>('select'), [copperRecord, setCopperRecord] = useState<PcbTrace | PcbVia | null>(null);
  const copper = copperRecord?.id ?? null;
  // Several tracks and vias selected by a box (brief 187); one picked by a click is `copper`. Any other selection clears them.
  const [copperGroup, setCopperGroup] = useState<string[]>(NO_IDS);
  const setCopper = (id: string | null) => { setCopperGroup(NO_IDS); setCopperRecord(id ? pcb.traces.find((item) => item.id === id) ?? pcb.vias.find((item) => item.id === id) ?? null : null); };
  // A note written on copper is about the tracks and vias picked, and one shown again picks them (brief 204).
  useAnnotatePlace('pcb', { source: () => copperTarget(pcb, boardId, copperGroup.length ? copperGroup : copper ? [copper] : [], project.nets), reveal: (target) => { if (target.kind === 'copper' && target.boardId === boardId) setCopper(target.ids?.[0] ?? null); } });
  // Area select (brief 187): a left drag on the board draws a box and only that — it moves nothing and pans nothing.
  const [areaMode, setAreaMode] = useState(false);
  const [cursor, setCursor] = useState<Vec2 | null>(null), [properties, setProperties] = useState(false), [dialog, setDialog] = useState<Dialog | null>(null);
  // The 3D callout put away (brief 172) by its × or by Details, for the component selected; selecting again brings it back.
  const [calloutClosed, setCalloutClosed] = useState<string | null>(null), selectionKey = selection.join(' ');
  useEffect(() => { if (selectionKey !== calloutClosed) setCalloutClosed(null); }, [selectionKey]);
  const [navigator, setNavigator] = useState(true), [focusTarget, setFocusTarget] = useState<BoardFocus | null>(null);
  // A part shown here from elsewhere — "See it on the PCB" (brief 183): brought into view if it is not, and ringed. In 3D the
  // selected part is called out instead (brief 169).
  const reveal = useApp((state) => state.pcbReveal), [spot, setSpot] = useState<{ id: string; key: number } | null>(null);
  useEffect(() => {
    if (!reveal || !project.pcb.placements[reveal]) return;
    useApp.setState({ pcbReveal: null });
    if (view.mode !== '2d') return;
    const rect = sheet.ref.current?.getBoundingClientRect(), bounds = boardFocusBounds(project, lookup, { kind: 'part', id: reveal });
    // A board seen for the first time is fitted whole (below): the part is in view then.
    const next = rect && bounds && remembered.fitted ? revealView(sheet.view, rect, bounds) : null;
    if (next) sheet.setView(next);
    setSpot({ id: reveal, key: Date.now() });
  }, [reveal, project, view.mode]);
  const routingTab = view.routingPanel, setRoutingTab = (tab: RoutingSettingsTab | null) => { if (tab) { zones.cancel(); graphics.cancel(); } changeView({ routingPanel: tab, ...(tab ? { zonesPanel: false, selectedRegion: null, graphicsPanel: false } : {}) }); };
  const [viewRevision, setViewRevision] = useState(remembered.revision);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null), [detailsTab, setDetailsTab] = useState<PcbDetailsTab | null>(null);
  // A region's properties, opened by a double-click on its outline (brief 158).
  const [regionPanel, setRegionPanel] = useState(false);
  // A region under the pointer (brief 159), what the right-click adds at its point, and the measure tool.
  // A box drawn with Shift on the empty board selects the components in it (brief 159).
  const [box, setBox] = useState<{ from: Vec2; to: Vec2; adding: boolean } | null>(null);
  // A press that began on a component ends there: its pointer-up is not a click on the empty board.
  const onPart = useRef(false);
  const [hoverRegion, setHoverRegion] = useState<RegionRef | null>(null), [adding, setAdding] = useState<{ kind: 'via' | 'hole' | 'testPoint'; at: Vec2; hole?: PcbMountingHole } | null>(null);
  const [measuring, setMeasuring] = useState<{ from: MeasurePoint | null; to: MeasurePoint | null } | null>(null), menuAt = useRef<Vec2>([0, 0]);
  const [menuHole, setMenuHole] = useState<PcbMountingHole | null>(null);
  // The selection filter: a kind left out is not picked here either.
  const picks = (kind: PcbPickKind) => !view.unpickable.includes(kind);
  const holeAt = (point: Vec2) => picks('holes') ? pcbConfiguration(project.pcb).holes.find((hole) => Math.hypot(hole.at[0] - point[0], hole.at[1] - point[1]) <= hole.diameter / 2 + .3) ?? null : null;
  const regionHere = (point: Vec2, cycle = false) => picks('regions') ? regionAt(project, view, point, cycle) : null;
  const removeHole = (hole: PcbMountingHole) => { const holes = pcbConfiguration(project.pcb).holes; void dispatch({ type: 'pcb.configure', projectId: source.id, boardId, configuration: { holes: holes.filter((item) => item.id !== hole.id) }, expected: { holes } }); };
  // What the right-click adds where the pointer was (brief 159).
  const addAt = {
    pour: () => { startRegion('pour'); zones.firstCorner(menuAt.current); },
    keepout: () => { startRegion('keepout'); zones.firstCorner(menuAt.current); },
    via: () => setAdding({ kind: 'via', at: menuAt.current }),
    hole: () => setAdding({ kind: 'hole', at: menuAt.current }),
    testPoint: () => setAdding({ kind: 'testPoint', at: menuAt.current }),
    text: () => { cancel(); graphics.start('text', `${view.graphicLayer.startsWith('bottom') ? 'bottom' : 'top'}-silk`, menuAt.current); },
    opening: () => { cancel(); graphics.start('rect', `${view.graphicLayer.startsWith('bottom') ? 'bottom' : 'top'}-mask`, menuAt.current); },
    // A dimension on the fabrication drawing, from the corner, pad or hole nearest the right-click (brief 159).
    dimension: () => { cancel(); graphics.start('dimension', 'drawing', measurePoint(project, pads, config.holes, menuAt.current, 6 / sheet.view.k).at); },
    route: () => { chooseTool('route'); },
    measure: () => { cancel(); setTool('select'); setMeasuring({ from: { at: menuAt.current }, to: null }); },
  };
  // The rule check (brief 158): its panel, what it shows, and the violation picked.
  const [drcPanel, setDrcPanel] = useState(false), [drcFilter, setDrcFilter] = useState<DrcFilter>({ errors: true, warnings: true, board: true }), [violation, setViolation] = useState<string | null>(null);
  const drcStored = useApp((state) => state.drc[boardId]) ?? null, drcJob = useApp((state) => state.jobs.find((job) => job.key === `pcb.drc:${boardId}`)) ?? null;
  const zones = useBoardZones(project, boardId, view, changeView);
  const graphics = useBoardGraphics(project, boardId, view, changeView);
  // The outline drawn so its box moves the board's origin (brief 161): the view moves with it, so the board stays put on screen.
  const outline = useBoardOutline(project, boardId, (shift) => { const place = sheet.view; sheet.setView({ ...place, x: place.x - shift[0] * place.k, y: place.y - shift[1] * place.k }); });
  const [outlineMenu, setOutlineMenu] = useState<{ corner: number; x: number; y: number } | null>(null);
  const [layerMenu, setLayerMenu] = useState<{ layer: PcbLayerKey; x: number; y: number } | null>(null);
  // Single layer mode (brief 163): the current layer as it is, the rest grey; a mask shown alone shows where it is open.
  // The current layer stands out (brief 167): the others faded, or in single layer mode grey and out of reach.
  const single = singleLayerOf(view), focusLayer = focusLayerOf(view), fade = otherClass(view), maskSide = view.mode === '2d' ? maskShown(focusLayer) : null;
  const routing = useBoardRouting(boardId, cursor, tool === 'route' && !view.zoneTool), drag = useFootprintDrag(project, sheet.view.k, boardId);
  const editGesture = tool === 'drag' || tool === 'slide' ? tool : null;
  const copperEdit = useNativeCopperDrag(boardId, cursor, editGesture);
  const press = useCopperPress(copperEdit);
  const slideable = !!routing.nativeStatus.editing?.includes('slide'), draggable = !!routing.nativeStatus.editing?.includes('drag');
  const editing = useMemo(() => ({ slide: slideable, drag: draggable }), [slideable, draggable]);
  const locked = drag.active || drag.saving || routing.saving || zones.saving || copperEdit.saving || graphics.saving;
  const drawing = copperEdit.live ?? routing.live ?? drag.live;
  const zoneDisplay = useMemo(() => ({ ...drawing, boards: [{ id: boardId, name: boardById(source, boardId).name }] }), [drawing, boardId]);
  const zoneView = useMemo(() => boardZoneFillDisplay(zoneDisplay, lookup, boardId), [zoneDisplay, lookup, boardId]), zoneFill = zoneView.fill;
  const zoneState = useMemo(() => boardZoneFillDisplay(source, lookup, boardId), [source, lookup, boardId]);
  const pads = useMemo(() => pcbPads(drag.live, lookup), [drag.live, lookup]);
  // The board's mounting holes picked and dragged (brief 164); the drill layer, while it is current, draws every hole.
  const holes = useBoardHoles(project, boardId);
  const drillMap = useMemo(() => view.mode === '2d' && view.currentLayer === 'drill' && view.showHoles ? drillHoles(drag.live, lookup, pads, pcbConfiguration(drag.live.pcb).holes) : null, [view.mode, view.currentLayer, view.showHoles, drag.live, lookup, pads]);
  useEffect(() => { if (selection.length || view.selectedRegion || view.selectedGraphic) holes.select(null); }, [selection, view.selectedRegion, view.selectedGraphic]);
  const rats = useMemo(() => ratsnest(drawing, lookup), [drawing, lookup]);
  const problems = useMemo(() => allIssues.filter((issue) => issue.code.startsWith('pcb.') && issue.severity === 'error' && (!issue.boardId || issue.boardId === boardId)), [allIssues, boardId]);
  const drcResult = useMemo(() => { if (!drcStored || drcStored.projectId !== source.id) return null; let key = ''; try { key = drcSourceKey(source, lookup, boardId); } catch { /* unreadable: out of date */ } return { ...drcStored, stale: drcStored.key !== key }; }, [drcStored, source, lookup, boardId]);
  const drcShown = useMemo(() => drcResult && drcFilter.board ? shownViolations(drcResult.violations, drcFilter) : [], [drcResult, drcFilter]);
  const drcErrors = drcResult?.violations.filter((item) => !item.excluded && item.severity === 'error').length ?? 0, drcWarnings = drcResult ? drcResult.violations.filter((item) => !item.excluded).length - drcErrors : 0;
  const partId = selection.length === 1 && project.parts.some((part) => part.id === selection[0]) ? selection[0] : null;
  const placed = Object.keys(pcb.placements).length;
  const context = !editGesture && !routingTab && !view.zonesPanel && !view.graphicsPanel && properties;
  // The net under the pointer stands out (brief 176) while the board is only looked at: Select, nothing drawn, measured or dragged.
  // Copper only: on a copper layer or on All, never while the silkscreen, the mask or a mechanical layer is picked out.
  const pickedLayer = focusLayerOf(view);
  const hoverNets = view.mode === '2d' && tool === 'select' && !areaMode && !routing.draft && !copperEdit.active && !measuring && !zones.draft && !graphics.drawing && (pickedLayer === null || isCopperLayer(pickedLayer));
  useEffect(() => { if (!hoverNets) endHover(); }, [hoverNets]);
  useEffect(() => endHover, []);
  const focusedNet = project.nets.find((net) => net.id === view.focusedNetId);
  const grid = sheet.view.k < 5 ? 10 : sheet.view.k > 20 ? 1 : 5;

  const cancel = () => { press.clear(); drag.cancel(); routing.cancel(); copperEdit.cancel(); zones.cancel(); graphics.cancel(); outline.cancel(); sheet.endPan(); setCursor(null); };
  const chooseTool = (next: 'select' | 'route' | CopperGesture) => {
    routing.cancel(); copperEdit.cancel(); zones.cancel(); setTool(next); setAreaMode(false);
    if (next === 'select') setRoutingTab(null);
    else { setProperties(false); setCopper(null); select([]); changeView({ zonesPanel: false, selectedRegion: null, selectedGraphic: null, graphicTool: null }); }
    if (next !== 'select') changeView({ showCopper: true, hiddenLayers: view.hiddenLayers.filter((layer) => layer !== view.activeLayer), ...(next !== 'route' ? { routingPanel: null } : {}) });
  };
  const setMode = (mode: '2d' | '3d') => { if (locked) return; cancel(); setRoutingTab(null); changeView({ mode }); };
  const focus = (target: BoardFocus) => { if (locked) return; cancel(); changeView({ mode: '2d' }); setFocusTarget(target); };
  const focusSelection = () => { const target: BoardFocus | null = view.selectedRegion ? { kind: 'region', id: view.selectedRegion.id } : partId ? { kind: 'part', id: partId } : copper ? { kind: 'copper', id: copper } : focusedNet ? { kind: 'net', id: focusedNet.id } : null; if (target) focus(target); };
  useEffect(() => {
    if (!view.zonesPanel && !view.zoneTool && !regionPanel && zones.draft) { zones.cancel(); return; }
    if (view.zonesPanel || view.zoneTool) { setProperties(false); if (routingTab) changeView({ routingPanel: null }); }
    if (view.zoneTool || zones.draft) { routing.cancel(); copperEdit.cancel(); setTool('select'); setCopper(null); select([]); if (view.zoneTool && !view.zonesPanel) changeView({ zonesPanel: true }); }
  }, [view.zonesPanel, view.zoneTool, !!zones.draft, regionPanel]);
  useEffect(() => { if (!view.selectedRegion) setRegionPanel(false); }, [view.selectedRegion?.kind, view.selectedRegion?.id]);
  useEffect(() => {
    if (!focusTarget || view.mode !== '2d') return;
    const rect = sheet.ref.current?.getBoundingClientRect(), bounds = boardFocusBounds(project, lookup, focusTarget);
    setFocusTarget(null);
    if (!rect || !bounds) return;
    remembered.fitted = true;
    const w = bounds.x1 - bounds.x0, h = bounds.y1 - bounds.y0;
    const k = Math.max(.05, Math.min(20, (rect.width - 72) / w, (rect.height - 136) / h));
    sheet.setView({ k, x: (rect.width - w * k) / 2 - bounds.x0 * k, y: 112 + (rect.height - 136 - h * k) / 2 - bounds.y0 * k });
  }, [focusTarget, view.mode, project, lookup]);
  useEffect(() => { drag.cancel(); routing.cancel(); copperEdit.cancel(); sheet.endPan(); setCursor(null); setTool('select'); }, [view.mode]);
  // A selection follows its copper while only its size changes (brief 152); copper that moved or was renumbered is not it any more.
  useEffect(() => {
    if (!copperRecord) return;
    const current = pcb.traces.find((item) => item.id === copper) ?? pcb.vias.find((item) => item.id === copper);
    const place = (item: PcbTrace | PcbVia | undefined) => item && JSON.stringify('points' in item ? [item.netId, item.layer, item.points] : [item.netId, item.at]);
    if (JSON.stringify(current) === JSON.stringify(copperRecord)) return;
    setCopperRecord(current && place(current) === place(copperRecord) ? current : null);
  }, [pcb, copperRecord, copper]);
  const fit = useCallback(() => {
    if (drag.active || drag.saving) return;
    const rect = sheet.ref.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    const b = boardDrawingBounds(project, lookup), width = b.x1 - b.x0, height = b.y1 - b.y0;
    const usableHeight = Math.max(1, rect.height - 112 - 66);
    const k = Math.min(30, Math.max(.01, Math.min((rect.width - 48) / width, usableHeight / height)));
    sheet.setView({ k, x: (rect.width - width * k) / 2 - b.x0 * k, y: 112 + (usableHeight - height * k) / 2 - b.y0 * k });
  }, [project, lookup, drag.active, drag.saving, sheet.ref]);
  useEffect(() => { if (view.mode === '2d' && !remembered.fitted && !focusTarget) { const frame = requestAnimationFrame(() => { remembered.fitted = true; fit(); }); return () => cancelAnimationFrame(frame); } }, [view.mode, fit, remembered, focusTarget]);
  const zoom = (factor: number) => {
    if (locked) return;
    const rect = sheet.ref.current?.getBoundingClientRect(); if (!rect) return;
    const k = Math.max(.05, Math.min(80, sheet.view.k * factor)), x = rect.width / 2, y = rect.height / 2;
    sheet.setView({ k, x: x - (x - sheet.view.x) * k / sheet.view.k, y: y - (y - sheet.view.y) * k / sheet.view.k });
  };
  const activate = (layer: PcbCopperLayer) => { if (locked) return; routing.setLayer(layer, cursor ?? undefined); if (view.hiddenLayers.includes(layer)) changeView({ hiddenLayers: view.hiddenLayers.filter((item) => item !== layer) }); };
  // null takes the selection away: a component picked again in the navigator or the 3D board is let go (brief 169).
  const pickPart = (id: string | null) => { zones.cancel(); changeView({ zonesPanel: false, selectedRegion: null, selectedGraphic: null }); setRoutingTab(null); setCopper(null); select(id ? [id] : []); };
  const togglePart = (id: string) => pickPart(selection.length === 1 && selection[0] === id ? null : id);
  const pickNet = (id: string | null) => { if (locked) return; cancel(); setCopper(null); select([]); changeView({ focusedNetId: id, ...(id ? { mode: '2d' } : {}) }); };
  const schematic = () => { cancel(); const state = useApp.getState(); state.setSchematicView({ section: 'boards', boardId }); state.setWorkspace('schematic'); };
  // A component is shown on its own page, ringed (brief 173); the board, on its overview.
  const showOnSchematic = (id: string) => { cancel(); useApp.getState().revealOnSchematic(id); };
  const place = async (id: string) => {
    if (locked) return;
    const current = useApp.getState().project, guard = { projectId: source.id, boardId };
    const conflict = placementEditConflict(current, guard, id, null);
    if (conflict || !current) return useApp.getState().toast('info', conflict ?? 'The project changed.');
    const board = boardLayout(current, boardId);
    const result = await dispatch({ type: 'pcb.place', ...guard, partId: id, x: board.width / 2, y: board.height / 2, rotation: 0, side: 'top', expected: null });
    if (result && useApp.getState().project?.id === source.id) pickPart(id);
  };
  // A component's own position lock, from its right-click menu (brief 184): guarded by where it was.
  const lockPart = () => {
    const before = partId && pcb.placements[partId];
    if (!before || !partId || locked) return;
    void dispatch({ type: 'pcb.placement.lock', projectId: source.id, boardId, partId, locked: !before.locked, expected: before });
  };
  const rotate = () => {
    const before = partId && pcb.placements[partId];
    if (!before || !partId || locked || before.locked) return;
    void dispatch({ type: 'pcb.place', projectId: source.id, boardId, partId, ...before, rotation: before.rotation + 90, expected: before });
  };
  // A component to the other side of the board where it stands (brief 168): its pads, courtyard and silkscreen mirrored with it.
  // Several selected go together, as one step; a locked one refuses it by name.
  const flip = () => {
    if (locked || routing.draft || zones.draft || copperEdit.active) return;
    const ids = (selection.length > 1 ? selection : partId ? [partId] : []).filter((id) => pcb.placements[id]);
    if (!ids.length) return;
    const stuck = ids.filter((id) => pcb.placements[id].locked);
    if (stuck.length) return useApp.getState().toast('info', `${stuck.join(', ')} ${stuck.length > 1 ? 'are' : 'is'} locked in place. Unlock ${stuck.length > 1 ? 'them' : 'it'} to flip.`);
    const placements = ids.map((id) => { const before = pcb.placements[id]; return { partId: id, x: before.x, y: before.y, rotation: before.rotation, side: before.side === 'bottom' ? 'top' as const : 'bottom' as const }; });
    void dispatch({ type: 'pcb.place.many', projectId: source.id, boardId, placements, expected: Object.fromEntries(ids.map((id) => [id, pcb.placements[id]])) });
  };
  const remove = () => {
    if (locked || routing.draft || copperEdit.active) return;
    if (zones.draft || graphics.drawing || outline.drawing) return;
    if (view.graphicsPanel && view.currentLayer === 'outline' && outline.removeSelected()) return;
    if (holes.selected) return holes.remove(holes.selected.id);
    if (graphics.selected) return graphics.remove();
    if (view.selectedRegion) return void zones.remove();
    if (partId && pcb.placements[partId]?.locked) return useApp.getState().toast('info', 'Unlock the component position before unplacing it.');
    if (copperGroup.length) {
      const records = Object.fromEntries(copperGroup.flatMap((id) => { const record = pcb.traces.find((item) => item.id === id) ?? pcb.vias.find((item) => item.id === id); return record ? [[id, record]] : []; }));
      void dispatch({ type: 'pcb.trace.remove', projectId: source.id, boardId, ids: Object.keys(records), expected: records }); setCopper(null); return;
    }
    if (copper && copperRecord) { void dispatch({ type: 'pcb.trace.remove', projectId: source.id, boardId, ids: [copper], expected: { [copper]: copperRecord } }); setCopper(null); }
    else if (partId && pcb.placements[partId]) void dispatch({ type: 'pcb.unplace', projectId: source.id, boardId, partId, expected: pcb.placements[partId] });
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('[role=dialog]') || target?.isContentEditable || target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || locked) return;
      if (event.key === 'Escape' && measuring) { event.preventDefault(); event.stopImmediatePropagation(); setMeasuring(null); return; }
      if (event.key === 'Escape' && regionPanel && !zones.draft) { event.preventDefault(); event.stopImmediatePropagation(); setRegionPanel(false); return; }
      if (event.key.toLowerCase() === 'm' && view.mode === '2d' && !routing.draft && !zones.draft && !copperEdit.active && !graphics.drawing) { event.preventDefault(); event.stopImmediatePropagation(); setMeasuring(measuring ? null : { from: null, to: null }); return; }
      if (event.key === '2' || event.key === '3') { event.preventDefault(); event.stopImmediatePropagation(); setMode(event.key === '2' ? '2d' : '3d'); return; }
      if (view.mode !== '2d') return;
      if ((event.key === 'Enter' || event.key === ' ') && target?.closest('button,a,[role=button]')) return;
      if (event.key === 'Enter' && copperEdit.active) { event.preventDefault(); event.stopImmediatePropagation(); void copperEdit.finish(cursor ?? undefined); }
      else if ((event.key.toLowerCase() === 'g' || event.key.toLowerCase() === 'd') && !routing.draft && !zones.draft && !copperEdit.active) { const next = event.key.toLowerCase() === 'g' ? 'drag' : 'slide'; if (routing.nativeStatus.editing?.includes(next)) { event.preventDefault(); event.stopImmediatePropagation(); chooseTool(next); } }
      else if (event.key === 'Enter' && outline.drawing) { event.preventDefault(); event.stopImmediatePropagation(); outline.finish(); }
      else if (event.key === 'Backspace' && outline.drawing) { event.preventDefault(); event.stopImmediatePropagation(); outline.back(); }
      else if (event.key === 'Enter' && graphics.drawing) { event.preventDefault(); event.stopImmediatePropagation(); graphics.finish(); }
      else if (event.key === 'Backspace' && graphics.drawing) { event.preventDefault(); event.stopImmediatePropagation(); graphics.back(); }
      else if (event.key === 'Enter' && zones.draft) { event.preventDefault(); event.stopImmediatePropagation(); void zones.finish(); }
      else if (event.key === 'Backspace' && zones.draft?.ring !== null && zones.draft?.ring !== undefined) { event.preventDefault(); event.stopImmediatePropagation(); zones.back(); }
      else if (event.key.toLowerCase() === 'b' && !routing.draft && !zones.draft && !copperEdit.active) { event.preventDefault(); event.stopImmediatePropagation(); void zones.fill(); }
      else if (event.key.toLowerCase() === 's' && event.shiftKey && !routing.draft && !zones.draft) { event.preventDefault(); changeView({ singleLayer: !view.singleLayer }); }
      else if (event.key.toLowerCase() === 'f') { event.preventDefault(); fit(); }
      else if (event.key === 'Backspace' && routing.draft) { event.preventDefault(); event.stopImmediatePropagation(); if (!view.routeOperation.startsWith('tune-')) routing.back(); }
      else if (event.key === ' ' && tool === 'route') { event.preventDefault(); event.stopImmediatePropagation(); routing.flip(); }
      else if (event.key === 'Enter' && routing.draft) { event.preventDefault(); event.stopImmediatePropagation(); void routing.finish(cursor ?? undefined); }
      else if (event.key.toLowerCase() === 'r') { event.preventDefault(); rotate(); }
      else if (event.key.toLowerCase() === 'l' && !routing.draft) { event.preventDefault(); flip(); }
      else if (event.key.toLowerCase() === 'x') { event.preventDefault(); chooseTool('route'); }
      else if (event.key.toLowerCase() === 'v') { event.preventDefault(); if (routing.draft) routing.via(cursor ?? undefined); else setTool('select'); }
    };
    const escape = () => { if (routing.saving || zones.saving || copperEdit.saving) return; cancel(); holes.cancel(); holes.select(null); setTool('select'); if (view.focusedNetId) changeView({ focusedNetId: null }); };
    window.addEventListener('keydown', key, true); window.addEventListener('rs:escape', escape); window.addEventListener('rs:pcb-delete', remove);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('rs:escape', escape); window.removeEventListener('rs:pcb-delete', remove); };
  });
  const at = (event: { clientX: number; clientY: number }): Vec2 => snapPcbPoint(sheet.toSheet(event.clientX, event.clientY), graphics.drawing || graphics.drag ? .1 : tool !== 'select' || copperEdit.active || press.active() ? view.routeGrid : .5);
  const move = (event: ReactPointerEvent) => {
    if (box) { setBox({ ...box, to: sheet.toSheet(event.clientX, event.clientY) }); return; }
    let next = at(event);
    if (tool === 'route') {
      const element = event.target as Element, padKey = element.closest('[data-pad]')?.getAttribute('data-pad'), viaId = element.closest('[data-via]')?.getAttribute('data-via'), trackId = element.closest('[data-track-hit]')?.getAttribute('data-track-hit');
      const pad = padKey && pads.find((item) => item.key === padKey), via = viaId && drawing.pcb.vias.find((item) => item.id === viaId), trace = trackId && drawing.pcb.traces.find((item) => item.id === trackId && item.layer === view.activeLayer);
      if (pad) next = [pad.x, pad.y]; else if (via) next = via.at; else if (trace) next = pcbTraceAnchor(trace, sheet.toSheet(event.clientX, event.clientY));
    } setCursor((before) => before?.[0] === next[0] && before[1] === next[1] ? before : next);
    const pressing = press.move(event);
    if (pressing === 'started') try { sheet.ref.current?.setPointerCapture(event.pointerId); } catch { /* the pointer is already gone */ }
    if (pressing) return;
    if (graphics.moveDrag(event, next) || zones.moveVertex(event, next)) return; if (!drag.move(event)) sheet.movePan(event);
    // The region under the pointer is outlined, so a person sees what a click there picks (brief 159).
    if (event.buttons === 0 && tool === 'select' && !measuring && !zones.draft && !graphics.drawing && !routing.draft && !copperEdit.active) {
      const element = event.target as Element, over = element.closest?.('[data-footprint],[data-pad],[data-track-hit],[data-via],[data-graphic]') ? null : regionHere(sheet.toSheet(event.clientX, event.clientY));
      setHoverRegion((before) => before?.kind === over?.kind && before?.id === over?.id ? before : over);
    } else if (hoverRegion) setHoverRegion(null);
  };
  // Select similar (Altium's Find Similar): from the track, via or component the menu is about, all that share one property.
  const similar = !menu ? NO_SIMILAR : copper ? similarCopper(project, copper, pcbUnits(pcb)) : partId ? similarParts(project, partId, (moduleId) => lookup(moduleId)?.name ?? moduleId) : NO_SIMILAR;
  const takeSimilar = (choice: SimilarChoice | undefined) => {
    if (!choice?.ids.length) return;
    if (copper || !partId) { if (choice.ids.length === 1) pickCopper(choice.ids[0]); else { setCopper(null); setCopperGroup(choice.ids); select([]); } }
    else { setCopper(null); select(choice.ids); }
  };
  // What a box takes (briefs 159, 187): left to right what lies wholly inside, right to left whatever it touches — components,
  // and the tracks and vias of the layer picked out (of every shown copper layer on All), as the selection filter allows.
  const endBox = (drawn: { from: Vec2; to: Vec2; adding: boolean }) => {
    setBox(null);
    if (Math.hypot(drawn.to[0] - drawn.from[0], drawn.to[1] - drawn.from[1]) * sheet.view.k <= 4) { if (areaMode && !drawn.adding) { setCopper(null); select([]); } return; }
    const layers = pickedLayer === null ? config.copperLayers.filter((layer) => !view.hiddenLayers.includes(layer)) : isCopperLayer(pickedLayer) ? [pickedLayer] : [];
    const parts = picks('components') ? partsInBox(project, lookup, drawn.from, drawn.to) : [];
    const found = copperInBox(project, drawn.from, drawn.to, layers, { tracks: picks('tracks'), vias: picks('vias') });
    const nextParts = drawn.adding ? [...new Set([...selection.filter((id) => pcb.placements[id]), ...parts])] : parts;
    const nextCopper = drawn.adding ? [...new Set([...copperGroup, ...(copper ? [copper] : []), ...found])] : found;
    if (!nextParts.length && !nextCopper.length) return;
    if (!nextParts.length && nextCopper.length === 1) { pickCopper(nextCopper[0]); return; }
    setCopper(null); setCopperGroup(nextCopper); select(nextParts);
  };
  const up = (event: ReactPointerEvent) => {
    if (onPart.current) { onPart.current = false; if (!drag.end(event)) sheet.endPan(); return; }
    if (box) { endBox(box); return; }
    if (press.active()) { if (event.button === 0) void letGo(at(event)); return; } if (graphics.endDrag() || zones.endVertex() || drag.end(event)) return; if (locked || event.button !== 0) { sheet.endPan(); return; } if (sheet.endPan() !== 'click') return; if (copperEdit.active) void copperEdit.finish(at(event)); else if (graphics.drawing) graphics.click(graphics.tool === 'dimension' && graphics.points.length < 2 ? measurePoint(project, pads, config.holes, sheet.toSheet(event.clientX, event.clientY), 6 / sheet.view.k).at : at(event)); else if (zones.draft) zones.corner(at(event)); else if (routing.draft) routing.corner(at(event)); else if (measuring) { const point = measurePoint(project, pads, config.holes, sheet.toSheet(event.clientX, event.clientY), 6 / sheet.view.k); setMeasuring(measuring.from && !measuring.to ? { from: measuring.from, to: point } : { from: point, to: null }); } else { const region = regionHere(sheet.toSheet(event.clientX, event.clientY), true); if (region) pickRegion(region.kind, region.id); else { select([]); setCopper(null); setProperties(false); if (view.selectedRegion || view.selectedGraphic) changeView({ selectedRegion: null, selectedGraphic: null }); } } };
  // Shift or Ctrl adds a component to the selection or takes it out; pressed on one of several selected, all of them move (brief 159).
  const footprint = (event: ReactPointerEvent, id: string) => {
    if (event.button !== 0 || tool !== 'select' || locked || routing.draft || measuring) return;
    event.stopPropagation();
    onPart.current = true;
    // The selection as it is now: two clicks may come before the window draws again.
    const selection = useApp.getState().selection;
    if (event.shiftKey || event.ctrlKey || event.metaKey) { setCopper(null); const placed = selection.filter((item) => pcb.placements[item]); select(placed.includes(id) ? placed.filter((item) => item !== id) : [...placed, id]); return; }
    const group = selection.length > 1 && selection.includes(id) ? selection : null;
    if (!group) pickPart(id);
    drag.begin(event, id, group ?? []);
  };
  const pad = (item: PcbPad) => { if (locked) return; if (tool === 'route') routing.pad(item); else if (editGesture) { if (copperEdit.active) void copperEdit.finish([item.x, item.y]); else useApp.getState().toast('info', 'Choose an existing track or via. Component pads stay fixed.'); } else pickPart(item.partId); };
  const showDialog = (next: Dialog) => { cancel(); setDialog(next); };
  const showDrc = (open = true) => { if (open) { zones.cancel(); graphics.cancel(); setProperties(false); setRegionPanel(false); setRoutingTab(null); changeView({ zonesPanel: false, graphicsPanel: false }); } setDrcPanel(open); };
  const runDrc = () => { showDrc(); if (!drcJob) void request('pcb.drc.run', { projectId: source.id, boardId }); };
  const pickViolation = (item: PcbDrcViolation) => { setViolation(item.id); const box = violationBox(project, pads, item); if (box) focus({ kind: 'box', id: item.id, box }); };
  const onViolation = useStable((id: string) => { const item = drcResult?.violations.find((entry) => entry.id === id); if (item) { setViolation(id); if (!drcPanel) showDrc(); } });
  // The drawing re-renders only when what it draws changes: the pointer moving over it changes the readout below, not the sheet (brief 154).
  const marks = useMemo(() => checksPending ? NO_FINDINGS : problems.filter((issue) => issue.board), [checksPending, problems]);
  const onFootprint = useStable((event: ReactPointerEvent, id: string) => footprint(event, id)), onPad = useStable((item: PcbPad) => pad(item));
  const onRegion = useStable((kind: 'zone' | 'keepout', id: string) => pickRegion(kind, id));
  // A silkscreen or mask graphic is picked and dragged with Select (brief 155).
  const onGraphic = useStable((event: ReactPointerEvent, id: string) => {
    if (tool !== 'select' || locked || routing.draft || zones.draft || copperEdit.active || graphics.drawing || event.button !== 0) return;
    // A graphic picked makes its layer the current one (brief 162): an open layer panel then shows it with its form.
    const layer = pcb.graphics?.find((item) => item.id === id)?.layer;
    setCopper(null); select([]); setProperties(false); changeView({ selectedGraphic: id, selectedRegion: null, ...(layer ? { currentLayer: layer } : {}) });
    graphics.beginDrag(event, id, at(event));
    try { sheet.ref.current?.setPointerCapture(event.pointerId); } catch { /* the pointer is already gone */ }
  });
  const showGraphics = (open: boolean, patch: Partial<PcbViewSettings> = {}) => { zones.cancel(); if (!open) graphics.cancel(); setProperties(false); changeView({ graphicsPanel: open, zonesPanel: false, zoneTool: null, routingPanel: null, selectedRegion: null, ...(open ? {} : { graphicTool: null }), ...patch }); };
  const drawOn = (layer: PcbGraphicLayer, patch: Partial<PcbViewSettings> = {}) => showGraphics(true, { graphicLayer: layer, currentLayer: layer, hiddenGraphicLayers: view.hiddenGraphicLayers.filter((item) => item !== layer), ...patch });
  const openLayerMenu = (event: ReactMouseEvent, layer: PcbLayerKey) => { event.preventDefault(); if (locked) return; selectLayer(layer, false, true); setLayerMenu({ layer, x: event.clientX, y: event.clientY }); };
  // A layer is picked out while the others are dimmed or greyed (briefs 163, 167); with neither, every layer is as it is.
  const layerPicked = view.singleLayer || view.dimOthers;
  /** Every layer in its own colour, nothing dimmed (brief 169): no layer picked out, its panel put away. */
  const allLayers = () => { if (locked) return; outline.cancel(); graphics.cancel(); changeView({ dimOthers: false, singleLayer: false, graphicsPanel: false }); };
  /**
   * One layer is the current one (brief 162): a click makes it so and picks it out, and an open layer panel follows; `open` shows
   * its Properties (brief 163). The layer picked out, clicked again, is let go (brief 169) — unless `keep` (its right-click menu).
   */
  const selectLayer = (layer: PcbLayerKey, open = false, keep = false) => {
    if (locked) return;
    if (!open && !keep && layerPicked && view.currentLayer === layer) return allLayers();
    const pick: Partial<PcbViewSettings> = layerPicked ? {} : { dimOthers: true };
    if (layer !== 'outline') outline.cancel();
    if ((PCB_GRAPHIC_LAYERS as readonly string[]).includes(layer)) { if (layer !== view.graphicLayer) graphics.cancel(); return open ? drawOn(layer as PcbGraphicLayer, pick) : changeView({ currentLayer: layer, hiddenGraphicLayers: view.hiddenGraphicLayers.filter((item) => item !== layer), ...pick }); }
    if (layer !== 'outline') activate(layer as PcbCopperLayer);
    if (open) showGraphics(true, { currentLayer: layer, ...pick }); else changeView({ currentLayer: layer, ...pick });
  };
  const onCopperPress = useStable((id: string, handle: CopperHandle, event: ReactPointerEvent, where?: Vec2 | [Vec2, Vec2]) => pressCopper(id, handle, event, where));
  const onCopper = useStable((id: string, event: ReactMouseEvent) => { if (press.takeDrag()) return; if (!locked) { if (tool === 'route') routing.copper(id, sheet.toSheet(event.clientX, event.clientY)); else if (editGesture) { if (copperEdit.active) void copperEdit.finish(at(event)); else void copperEdit.begin(id, sheet.toSheet(event.clientX, event.clientY)); } else pickCopper(id); } });
  const preset = (next: PcbViewSettings['view']) => { remembered.revision++; setViewRevision(remembered.revision); changeView({ view: next }); };
  const startRegion = (kind: 'pour' | 'keepout') => { if (locked || routing.draft) return; cancel(); setTool('select'); setProperties(false); setCopper(null); select([]); changeView({ mode: '2d', zoneTool: kind, zonesPanel: true, routingPanel: null, selectedRegion: null, showCopper: true, graphicsPanel: false, graphicTool: null, selectedGraphic: null }); };
  const pickRegion = (kind: 'zone' | 'keepout', id: string, panel?: boolean) => { if (locked) return; cancel(); setTool('select'); setCopper(null); select([]); setProperties(false); const selected = regionById(project, { kind, id }); const layer = selected?.kind === 'zone' ? selected.value.layer : selected?.value.layers.includes(view.activeLayer) ? view.activeLayer : selected?.value.layers[0]; changeView({ selectedRegion: { kind, id }, zonesPanel: panel ?? view.zonesPanel, routingPanel: null, ...(layer ? { activeLayer: layer, hiddenLayers: view.hiddenLayers.filter((item) => item !== layer), showCopper: true } : {}) }); };
  // A track or a via is selected with Select, dragged where it lies and asked about by a double-click (brief 152).
  const copperUnder = (target: EventTarget) => { const element = target as Element; return element.closest?.('[data-track-hit]')?.getAttribute('data-track-hit') ?? element.closest?.('[data-track-corner]')?.getAttribute('data-track-corner') ?? element.closest?.('[data-via]')?.getAttribute('data-via') ?? null; };
  const pickCopper = (id: string) => { zones.cancel(); changeView({ selectedRegion: null, zonesPanel: false, selectedGraphic: null }); setCopper(id); select([]); };
  const openProperties = () => { if (editGesture) { copperEdit.cancel(); setTool('select'); } zones.cancel(); changeView({ zonesPanel: false, selectedRegion: null, graphicsPanel: false }); setRoutingTab(null); setProperties(true); };
  const doubleClick = (target: EventTarget, point?: Vec2) => {
    if (graphics.drawing) return graphics.finish();
    if (tool !== 'select' || locked || routing.draft || zones.draft || copperEdit.active || measuring) return;
    const graphicId = (target as Element).closest?.('[data-graphic]')?.getAttribute('data-graphic');
    if (graphicId) { const layer = pcb.graphics?.find((item) => item.id === graphicId)?.layer; return showGraphics(true, { selectedGraphic: graphicId, ...(layer ? { currentLayer: layer } : {}) }); }
    const zoneId = (target as Element).closest?.('[data-zone]')?.getAttribute('data-zone'), keepoutId = (target as Element).closest?.('[data-keepout]')?.getAttribute('data-keepout');
    if (zoneId || keepoutId) { pickRegion(zoneId ? 'zone' : 'keepout', (zoneId ?? keepoutId)!, false); setRegionPanel(true); return; }
    // A mounting hole opens its size and place; anywhere else on a region, its properties (brief 159).
    const hole = point && !(target as Element).closest?.('[data-footprint],[data-pad],[data-track-hit],[data-via]') ? holeAt(point) : null;
    if (hole) { setAdding({ kind: 'hole', at: hole.at, hole }); return; }
    const region = point && !(target as Element).closest?.('[data-footprint],[data-pad],[data-track-hit],[data-via]') ? regionHere(point) : null;
    if (region) { pickRegion(region.kind, region.id, false); setRegionPanel(true); return; }
    const copperId = copperUnder(target), footprintId = (target as Element).closest?.('[data-footprint]')?.getAttribute('data-footprint');
    if (copperId) pickCopper(copperId); else if (footprintId) pickPart(footprintId); else return;
    openProperties();
  };
  const pressCopper = (id: string, handle: CopperHandle, event: ReactPointerEvent, where?: Vec2 | [Vec2, Vec2]) => {
    if (tool !== 'select' || locked || routing.draft || zones.draft || copperEdit.active || view.mode !== '2d') return;
    pickCopper(id);
    const trace = pcb.traces.find((item) => item.id === id), via = pcb.vias.find((item) => item.id === id), item = trace ?? via;
    if (!item || (handle === 'segment' ? !editing.slide : !editing.drag)) return;
    const pointer = sheet.toSheet(event.clientX, event.clientY);
    const segment = handle === 'segment' ? where as [Vec2, Vec2] | undefined : undefined;
    const anchor: Vec2 = via ? via.at : segment ? slideAnchor(segment[0], segment[1], pointer, trace!.width) : where as Vec2 | undefined ?? pointer;
    const layer = trace?.layer ?? view.activeLayer;
    if (trace && trace.layer !== view.activeLayer) activate(trace.layer);
    press.down({ id, netId: item.netId, handle, gesture: handle === 'segment' ? 'slide' : 'drag', layer, at: anchor, x: event.clientX, y: event.clientY });
  };
  const letGo = async (point: Vec2) => {
    const outcome = await press.up(point);
    if (outcome?.end !== 'ok') return;
    const latest = useApp.getState().project;
    // The board's copper was numbered anew: select what now lies where it was let go.
    if (latest?.id === source.id) setCopperRecord(copperNear(projectForBoard(latest, boardId), outcome.press.netId, point, outcome.press.handle));
  };
  // Properties are asked for (brief 129) — by the toolbar, the canvas tools and the right-click menu, all through here.
  const toggleProperties = () => { if (editGesture) { copperEdit.cancel(); setTool('select'); } zones.cancel(); graphics.cancel(); changeView({ zonesPanel: false, selectedRegion: null, graphicsPanel: false }); setRoutingTab(null); setProperties(!context); };
  // Right-click: the menu of the component under the pointer, else of what is selected, else of the board (brief 123).
  const openMenu = (event: { preventDefault(): void; clientX: number; clientY: number; target: EventTarget }) => {
    event.preventDefault();
    if (locked || routing.draft || tool !== 'select') return;
    const id = (event.target as Element).closest('[data-footprint]')?.getAttribute('data-footprint'), under = copperUnder(event.target), graphicId = (event.target as Element).closest('[data-graphic]')?.getAttribute('data-graphic');
    const point = sheet.toSheet(event.clientX, event.clientY), clamp = (value: number, max: number) => Math.min(max - 1, Math.max(1, value)); menuAt.current = snapPcbPoint([clamp(point[0], pcb.width), clamp(point[1], pcb.height)], .5);
    const hole = !graphicId && !under && !id ? holeAt(point) : null, region = !graphicId && !under && !id && !hole ? regionHere(point) : null;
    setMenuHole(hole);
    if (graphicId) { const layer = pcb.graphics?.find((item) => item.id === graphicId)?.layer; setCopper(null); select([]); changeView({ selectedGraphic: graphicId, selectedRegion: null, ...(layer ? { currentLayer: layer } : {}) }); }
    else if (under) pickCopper(under);
    else if (id) { const now = useApp.getState().selection; if (!(now.length > 1 && now.includes(id))) pickPart(id); }
    else if (region) pickRegion(region.kind, region.id);
    else if (!hole) { setCopper(null); select([]); if (view.selectedRegion || view.selectedGraphic) changeView({ selectedRegion: null, selectedGraphic: null }); }
    setMenu({ x: event.clientX, y: event.clientY });
  };
  // A layer's own display colour overrides the theme's for this board (brief 156).
  return <div className="pcb-workspace" style={boardLayerColorVariables(config.stackup.stack)}>
    <BoardToolbar name={boardById(source, boardId).name} boardId={boardId} mode={view.mode} setMode={setMode} navigator={() => setNavigator(!navigator)} navigatorOpen={navigator} propertiesOpen={context} setup={() => showDialog({ kind: 'setup', tab: 'board' })} properties={toggleProperties}>
      <BoardZonesMenu disabled={locked || !!routing.draft || !!zones.draft || copperEdit.active} canPour={!!project.nets.length} open={view.zonesPanel} start={startRegion} toggle={() => { zones.cancel(); graphics.cancel(); setProperties(false); setRoutingTab(null); changeView({ zonesPanel: !view.zonesPanel, graphicsPanel: false }); }} graphicsOpen={view.graphicsPanel} toggleGraphics={() => showGraphics(!view.graphicsPanel, view.graphicsPanel ? {} : { currentLayer: view.graphicLayer })} startGraphic={(kind, on) => { cancel(); graphics.start(kind, `${view.graphicLayer.startsWith('bottom') ? 'bottom' : 'top'}-${on}`); }} />
      <BoardActions projectId={source.id} boardId={boardId} placed={placed} routed={!!pcb.traces.length} disabled={locked || !!routing.draft || !!zones.draft || copperEdit.active} manufacture={(tab) => showDialog({ kind: 'manufacture', tab })} check={() => drcPanel && !drcJob ? showDrc(false) : drcResult && !drcResult.stale ? showDrc() : runDrc()} />
    </BoardToolbar>
    <div className="pcb-workarea workspace-dock-area">{navigator && <BoardNavigator project={source} local={project} boardId={boardId} lookup={lookup} view={view} selection={selection} focusedNetId={view.focusedNetId} pickNet={pickNet} focusNet={(id) => { pickNet(id); focus({ kind: 'net', id }); }} focusPart={(id) => { pickPart(id); focus({ kind: 'part', id }); }} pickBoard={(id) => { cancel(); setBoardId(id); }} changeView={changeView} pickPart={pickPart} placePart={(id) => void place(id)} create={() => showDialog({ kind: 'name' })} rename={(id) => showDialog({ kind: 'name', boardId: id })} setup={() => showDialog({ kind: 'setup', tab: 'stackup' })} schematic={schematic} selectLayer={selectLayer} allLayers={allLayers} layerMenu={(layer, x, y) => setLayerMenu({ layer, x, y })} />}
      <main className={'pcb-editor ' + (view.mode === '2d' ? 'design' : 'review')}>
        {view.mode === '2d' ? <svg ref={sheet.ref} className={'pcb-sheet' + view.unpickable.map((kind) => ' pick-off-' + kind).join('') + (areaMode && tool === 'select' ? ' pcb-area-mode' : '')} aria-label="PCB design canvas" onPointerDownCapture={(event) => { if (!areaMode || tool !== 'select' || event.button !== 0 || locked || routing.draft || zones.draft || graphics.drawing || measuring || copperEdit.active) return; event.stopPropagation(); const point = sheet.toSheet(event.clientX, event.clientY); setBox({ from: point, to: point, adding: event.shiftKey || event.ctrlKey }); try { sheet.ref.current?.setPointerCapture(event.pointerId); } catch { /* the pointer is already gone */ } }} onPointerDown={(event) => { onPart.current = false; if (locked) return; if (event.button === 0 && holes.selected) holes.select(null); if (event.button === 0 && event.shiftKey && tool === 'select' && !routing.draft && !zones.draft && !graphics.drawing && !measuring && !copperEdit.active) { const point = sheet.toSheet(event.clientX, event.clientY); setBox({ from: point, to: point, adding: true }); try { sheet.ref.current?.setPointerCapture(event.pointerId); } catch { /* the pointer is already gone */ } return; } sheet.beginPan(event); }} onWheel={(event) => { if (!locked) sheet.onWheel(event); }} onContextMenu={openMenu} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.cancel(); zones.endVertex(); sheet.endPan(); }} onLostPointerCapture={() => { drag.cancel(); zones.endVertex(); sheet.endPan(); }} onDoubleClick={(event) => { if (zones.draft && zones.draft.ring !== null) { event.preventDefault(); void zones.finish(); } else doubleClick(event.target, sheet.toSheet(event.clientX, event.clientY)); }}>
          <defs><pattern id="pcb-screen-grid" x={sheet.view.x} y={sheet.view.y} width={grid * sheet.view.k} height={grid * sheet.view.k} patternUnits="userSpaceOnUse"><circle cx={0} cy={0} r={.7} fill="var(--pcb-grid)" /></pattern></defs><rect width="100%" height="100%" fill="url(#pcb-screen-grid)" />
          <g transform={sheet.transform}>
            <BoardSheet project={drawing} lookup={lookup} pads={pads} rats={rats} view={view} selection={selection} copper={copper} copperGroup={copperGroup} draft={routing.preview} routing={tool !== 'select'} hoverNets={hoverNets} changedCopper={copperEdit.active ? copperEdit.changedCopper : routing.changedCopper} zoneFill={zoneFill} zoneStale={zoneView.status === 'stale'} hoveredRegion={hoverRegion} regionEditing={!!zones.draft || graphics.drawing || !!measuring} onRegion={onRegion} cursor={null} routeProblems={copperEdit.active ? copperEdit.problems : routing.problems} marks={marks} scale={sheet.view.k} onFootprint={onFootprint} onPad={onPad} editing={editing} onCopperPress={onCopperPress} onCopper={onCopper} />
            <BoardNetLabels project={drawing} pads={pads} view={view} scale={sheet.view.k} readable={NET_NAME_PX[netNames]} />
            <BoardGraphicsArtwork graphics={drawing.pcb.graphics ?? NO_GRAPHICS} hidden={view.hiddenGraphicLayers} selected={view.selectedGraphic} scale={sheet.view.k} units={pcbUnits(pcb)} interactive={tool === 'select' && !graphics.drawing && !zones.draft && !routing.draft && !copperEdit.active} preview={graphics.preview(cursor)} drag={graphics.drag} onPress={onGraphic} single={focusLayer} fade={fade} />
            <BoardZonesDraft zones={zones} cursor={cursor} scale={sheet.view.k} toBoard={(event) => at(event)} />
            <BoardHoles holes={holes} scale={sheet.view.k} toBoard={(event) => sheet.toSheet(event.clientX, event.clientY)} map={drillMap} interactive={tool === 'select' && !routing.draft && !zones.draft && !graphics.drawing && !copperEdit.active && !measuring && view.showHoles && !holeMuted(single) && !(view.graphicsPanel && view.currentLayer === 'outline')} pick={() => { setCopper(null); select([]); changeView({ selectedRegion: null, selectedGraphic: null, currentLayer: 'drill' }); }} />
            {maskSide && <BoardMaskOpenings pads={pads} vias={drawing.pcb.vias} mask={pcbMask(drawing.pcb)} side={maskSide} />}
            <g className={focusLayer ? fade : undefined}><BoardRuleAreas rules={drawing.pcb.scopedRules} scale={sheet.view.k} /></g>
            {view.graphicsPanel && view.currentLayer === 'outline' && tool === 'select' && !routing.draft && !zones.draft && !copperEdit.active && <BoardOutlineHandles outline={outline} scale={sheet.view.k} toBoard={(event) => sheet.toSheet(event.clientX, event.clientY)} menu={(corner, x, y) => setOutlineMenu({ corner, x, y })} />}
            {box && <rect className={'pcb-select-box' + (box.to[0] < box.from[0] ? ' touching' : '')} x={Math.min(box.from[0], box.to[0])} y={Math.min(box.from[1], box.to[1])} width={Math.abs(box.to[0] - box.from[0])} height={Math.abs(box.to[1] - box.from[1])} strokeWidth={1 / sheet.view.k} strokeDasharray={box.to[0] < box.from[0] ? `${4 / sheet.view.k} ${3 / sheet.view.k}` : undefined} pointerEvents="none" />}
            {measuring && <BoardMeasure from={measuring.from} to={measuring.to ?? (measuring.from && cursor ? measurePoint(project, pads, config.holes, cursor, 6 / sheet.view.k) : null)} scale={sheet.view.k} units={pcbUnits(pcb)} />}
            {spot && (() => { const box = boardFocusBounds(project, lookup, { kind: 'part', id: spot.id }, 0); return box ? <Spotlight key={spot.key} pad={1.2} box={box} done={() => setSpot(null)} /> : null; })()}
            {drcShown.length > 0 && tool === 'select' && !copperEdit.active && <BoardViolations project={project} pads={pads} violations={drcShown} selected={violation} scale={sheet.view.k} pick={onViolation} />}
          </g>
        </svg> : <Suspense fallback={<div className="pcb-loading" role="status">Preparing 3D board…</div>}><Pcb3D project={source} boardId={boardId} lookup={lookup} selection={selection} onSelect={togglePart} onMissed={() => { if (selection.length) pickPart(null); }} hideCallout={context || calloutClosed === selectionKey} onCloseCallout={setCalloutClosed} onOpen={(id) => { pickPart(id); openProperties(); setCalloutClosed(id); }} onDetails={(id) => { pickPart(id); openProperties(); setCalloutClosed(id); }} onCode={(partId, path) => useApp.getState().openCode({ partId, path, line: 1 })} view={view.view} viewRevision={viewRevision} xray={view.xray} showBodies={view.showComponents} showCopper={view.showCopper} showHoles={view.showHoles} showReferences={view.showReferences} visibleLayers={config.copperLayers.filter((layer) => !view.hiddenLayers.includes(layer))} hiddenGraphicLayers={view.hiddenGraphicLayers} realistic={view.realistic} /></Suspense>}
        <NetHoverStyle />
        <div className="pcb-canvas-top">
          <BoardCanvasTools area={areaMode} toggleArea={() => { if (areaMode) setAreaMode(false); else { if (tool !== 'select') chooseTool('select'); setMeasuring(null); setAreaMode(true); } }} pickFilter={view.mode === '2d' ? <PickFilter off={view.unpickable} set={(unpickable) => changeView({ unpickable })} disabled={locked} /> : null} measuring={!!measuring} measure={() => { if (measuring) setMeasuring(null); else { cancel(); setTool('select'); setAreaMode(false); setMeasuring({ from: null, to: null }); } }} positionLock={<BoardPlacementLock project={source} boardId={boardId} disabled={locked || !!routing.draft || !!zones.draft || copperEdit.active} />} editing={routing.nativeStatus.editing} view={view} tool={tool} locked={locked} draft={!!routing.draft || !!zones.draft || copperEdit.active} placed={!!partId && !!pcb.placements[partId] && !pcb.placements[partId].locked} selected={!!partId || !!copper || copperGroup.length > 0 || !!view.selectedRegion || !!graphics.selected} setTool={chooseTool} rotate={rotate} flip={flip} side={partId ? pcb.placements[partId]?.side : undefined} remove={remove} zoom={zoom} focus={focusSelection} properties={toggleProperties} propertiesOpen={context} singleLayer={() => changeView({ singleLayer: !view.singleLayer })} preset={preset} exportModel={() => showDialog({ kind: 'manufacture', tab: 'model' })} />
          {view.mode === '2d' && !!(pcb.zones?.length || pcb.teardrops) && !zones.draft && !graphics.drawing && !copperEdit.active && !routing.draft && <BoardRegionsBar projectId={source.id} boardId={boardId} status={zoneState.status} auto={pcb.regionRebuild === 'auto'} filling={zones.filling} disabled={locked} rebuild={() => void zones.fill()} />}
        </div>
        {view.mode === '2d' && <BoardZonesDrawingBar zones={zones} />}
        {view.mode === '2d' && measuring && <div className="pcb-net-highlight pcb-measure-hint" role="status"><i style={{ background: 'var(--accent)' }} />{measuring.from && !measuring.to ? 'Click the second point' : measuring.to ? 'Click to measure again' : 'Measure · click a point: a pad, a via or a hole is caught at its centre'}<button className="icon-btn" title="Stop measuring (Esc)" aria-label="Stop measuring" onClick={() => setMeasuring(null)}><X size={12} /></button></div>}
        {regionPanel && zones.selected && <RegionDetails project={project} zones={zones} status={zoneState.status} fill={zoneState.fill} close={() => { zones.cancel(); setRegionPanel(false); }} rebuild={() => void zones.fill()} editBoundary={zones.editBoundary} addCutout={zones.addCutout} />}
        {view.mode === '2d' && <BoardGraphicsDrawingBar graphics={graphics} view={view} />}
        {view.mode === '2d' && editGesture && <BoardCopperEditBar gesture={editGesture} active={copperEdit.active} via={copperEdit.via} saving={copperEdit.saving} status={copperEdit.status} problems={copperEdit.problems} view={view} changeView={changeView} finish={() => void copperEdit.finish(cursor ?? undefined)} cancel={() => { copperEdit.cancel(); setTool('select'); }} />}
        {view.mode === '2d' && copperEdit.active && !editGesture && <div className="pcb-net-highlight" role="status"><i style={{ background: copperEdit.problems.length ? 'var(--err)' : 'var(--accent)' }} />{copperEdit.saving ? 'KiCad is working on the edit…' : copperEdit.problems.length ? copperEdit.problems[0].message : 'Let go to store · Esc puts it back'}</div>}
        {view.mode === '2d' && focusedNet && !routing.draft && !copperEdit.active && tool === 'select' && <div className="pcb-net-highlight" role="status"><i style={{ background: 'var(--accent)' }} />Highlighting <b>{focusedNet.name}</b><button className="icon-btn" title="Clear net highlight (Esc)" aria-label="Clear net highlight" onClick={() => pickNet(null)}><X size={12} /></button></div>}
        {view.mode === '2d' && !placed && !zones.draft && !pcb.zones?.length && !pcb.keepouts?.length && <div className="pcb-onboarding"><CircuitBoard size={24} /><h3>Place this board’s components</h3><p>Open Components to place assigned modules. Add or assign parts in Schematic.</p><button className="btn sm" onClick={schematic}>Open Schematic</button></div>}
        {view.mode === '2d' && tool === 'route' && <BoardRoutingBar units={pcbUnits(pcb)} displaced={routing.changedCopper.size} native={routing.engine === 'native'} availableModes={routing.nativeStatus.modes} fallbackReason={routing.nativeStatus.error} view={view} settingsOpen={!!routingTab} measurements={routing.measurements} settings={(tab) => setRoutingTab(tab ?? (routingTab ? null : 'route'))} draft={routing.draft} status={routing.status} problems={routing.problems} saving={routing.saving} changeView={changeView} via={() => routing.via(cursor ?? undefined)} back={routing.back} finish={() => void routing.finish(cursor ?? undefined)} cancel={routing.cancel} flip={routing.flip} canBack={routing.canBack} />}
      </main>
      <WorkspaceDock label="PCB tools">
        {view.mode === '2d' ? (
          <button className="tool" title="Fit board and copper (F)" aria-label="Fit board" disabled={locked} onClick={fit}><Scan size={15} />Fit</button>
        ) : (
          <button className={`tool ${view.realistic ? 'on' : ''}`} aria-pressed={view.realistic} title={view.realistic ? 'Switch to the review view with labels and region outlines' : 'Switch to realistic studio lighting and materials'} onClick={() => changeView({ realistic: !view.realistic })}><Sparkles size={14} />Realistic</button>
        )}
      </WorkspaceDock>
      {view.zonesPanel && <BoardZonesPanel project={project} boardId={boardId} view={view} zones={{ ...zones, error: zones.error || zoneState.error || '' }} status={zoneState.status} fill={zoneState.fill} select={pickRegion} clearRegion={() => changeView({ selectedRegion: null })} start={startRegion} close={() => { zones.cancel(); changeView({ zonesPanel: false }); }} />}
      {drcPanel && !view.zonesPanel && !view.graphicsPanel && !routingTab && <BoardDrcPanel result={drcResult} live={problems.filter((issue) => issue.board)} running={drcJob} filter={drcFilter} setFilter={setDrcFilter} selected={violation} pick={pickViolation} pickLive={(issue) => { if (issue.board) focus({ kind: 'box', id: issue.code, box: [issue.board[0] - 4, issue.board[1] - 4, issue.board[0] + 4, issue.board[1] + 4] }); }} run={runDrc} close={() => { setDrcPanel(false); setViolation(null); }} />}
      {!view.zonesPanel && view.graphicsPanel && <BoardLayerPanel project={project} boardId={boardId} lookup={lookup} view={view} graphics={graphics} outline={outline} holes={holes} addHole={() => setAdding({ kind: 'hole', at: [+(pcb.width / 2).toFixed(2), +(pcb.height / 2).toFixed(2)] })} changeView={changeView} close={() => { outline.cancel(); showGraphics(false); }} pickRegion={(kind, id) => { showGraphics(false); pickRegion(kind, id); }} startPour={() => startRegion('pour')} stackup={() => showDialog({ kind: 'setup', tab: 'stackup' })} />}
      {!view.zonesPanel && !view.graphicsPanel && routingTab && view.mode === '2d' && <BoardRoutingPanel project={project} lookup={lookup} boardId={boardId} view={view} tab={routingTab} active={!!routing.draft} saving={routing.saving} native={routing.engine === 'native'} netId={routing.draft?.netId} activeWidth={routing.draft?.width} measurements={routing.measurements} changeView={changeView} selectTab={setRoutingTab} close={() => setRoutingTab(null)} />}{context && <BoardContext project={source} boardId={boardId} lookup={lookup} partId={partId} copperId={copper} focus={focusSelection} close={() => { setProperties(false); setCopper(null); select([]); }} setup={() => showDialog({ kind: 'setup', tab: 'board' })} schematic={partId ? () => showOnSchematic(partId) : schematic} robot={() => { cancel(); if (partId) useApp.getState().revealInRobot(partId); else useApp.getState().setWorkspace('assembly'); }} remove={remove} tab={detailsTab} onTab={setDetailsTab} highlightedNet={view.focusedNetId} highlightNet={(id) => changeView({ focusedNetId: view.focusedNetId === id ? null : id })} />}</div>
    <footer className="pcb-statusbar" aria-label="PCB status">
      <div className="pcb-layer-strip" role="group" aria-label="PCB layers">{config.copperLayers.map((layer) => <button aria-pressed={layerPicked && view.currentLayer === layer} className={layerPicked && view.currentLayer === layer ? 'active' : ''} key={layer} disabled={locked} title={`${boardLayerName(layer)} — routed on; double-click for its properties, right-click for its menu`} onClick={(event) => { if (event.detail < 2) selectLayer(layer); }} onDoubleClick={() => selectLayer(layer, true)} onContextMenu={(event) => openLayerMenu(event, layer)}><i style={{ background: boardLayerColor(layer), opacity: view.hiddenLayers.includes(layer) ? .3 : 1 }} />{boardLayerName(layer)}</button>)}<i className="pcb-strip-gap" />{PCB_GRAPHIC_LAYERS.map((layer) => <button aria-pressed={layerPicked && view.currentLayer === layer} className={layerPicked && view.currentLayer === layer ? 'active' : ''} key={layer} disabled={locked} title={'The ' + (layer === 'drawing' ? 'fabrication drawing' : GRAPHIC_LAYER_SHORT[layer].toLowerCase() + (layer.endsWith('silk') ? 'screen' : '')) + ' — double-click for its properties, right-click for its menu'} onClick={(event) => { if (event.detail < 2) selectLayer(layer); }} onDoubleClick={() => selectLayer(layer, true)} onContextMenu={(event) => openLayerMenu(event, layer)}><i className="pcb-graphic-dot" style={{ background: graphicLayerColor(layer), opacity: view.hiddenGraphicLayers.includes(layer) ? .3 : 1 }} />{GRAPHIC_LAYER_SHORT[layer]}</button>)}<button aria-pressed={layerPicked && view.currentLayer === 'outline'} className={layerPicked && view.currentLayer === 'outline' ? 'active' : ''} disabled={locked} title="The board's outline (Edge.Cuts) — double-click to edit its corners and cutouts" onClick={(event) => { if (event.detail < 2) selectLayer('outline'); }} onDoubleClick={() => selectLayer('outline', true)} onContextMenu={(event) => openLayerMenu(event, 'outline')}><i className="pcb-graphic-dot" style={{ background: 'var(--pcb-edge-cuts)' }} />Outline</button><button aria-pressed={layerPicked && view.currentLayer === 'drill'} className={layerPicked && view.currentLayer === 'drill' ? 'active' : ''} disabled={locked} title="What is drilled: every hole and via — double-click for the drill table, right-click for its menu" onClick={(event) => { if (event.detail < 2) selectLayer('drill'); }} onDoubleClick={() => selectLayer('drill', true)} onContextMenu={(event) => openLayerMenu(event, 'drill')}><i className="pcb-graphic-dot" style={{ background: 'var(--pcb-drill)', opacity: view.showHoles ? 1 : .3 }} />Drills</button><i className="pcb-strip-gap" /><button aria-pressed={!layerPicked} className={'pcb-strip-all' + (!layerPicked ? ' active' : '')} disabled={locked} title="Every layer in its own colour — nothing dimmed" onClick={allLayers}><Layers2 size={11} />All</button></div>
      <div className="pcb-status-data" role="group" aria-label="PCB checks and board status">
        <button className={'pcb-drc-chip' + (drcResult ? drcErrors ? ' err' : drcWarnings ? ' warn' : ' ok' : '') + (drcResult?.stale ? ' stale' : '')} aria-pressed={drcPanel} title={drcResult ? `Rule check${drcResult.stale ? ' (the board changed since)' : ''}: ${drcErrors} errors, ${drcWarnings} warnings` : 'Rule check: not run yet'} onClick={() => showDrc(!drcPanel)}><i />{drcResult ? `${drcErrors} · ${drcWarnings}` : 'DRC'}</button><BackgroundWork />{view.mode === '2d' && <span className="pcb-coordinate">X {cursor ? formatPcbValue(cursor[0], pcbUnits(pcb)) : '—'}　Y {cursor ? formatPcbValue(cursor[1], pcbUnits(pcb)) : '—'} {pcbUnitLabel(pcbUnits(pcb))}</span>}<span>Snap {formatPcbLength(tool !== 'select' ? view.routeGrid : .5, pcbUnits(pcb))}</span><span>{placed} placed · {rats.length} open</span><button onClick={() => showDrc(true)}>{checksPending ? 'Updating checks…' : problems.length + ' local findings ↗'}</button><span>{formatPcbValue(pcb.width, pcbUnits(pcb))} × {formatPcbValue(pcb.height, pcbUnits(pcb))} × {formatPcbLength(config.stackup.thickness, pcbUnits(pcb))}</span>
      </div>
    </footer>
    {dialog?.kind === 'setup' && <BoardSetupDialog project={source} boardId={boardId} initialTab={dialog.tab} close={() => setDialog(null)} />}{dialog?.kind === 'name' && <BoardNameDialog project={source} boardId={dialog.boardId} close={() => setDialog(null)} />}{adding?.kind === 'via' && <AddViaDialog project={source} boardId={boardId} lookup={lookup} at={adding.at} netId={view.focusedNetId} close={() => setAdding(null)} />}{adding?.kind === 'testPoint' && <AddTestPointDialog project={source} boardId={boardId} at={adding.at} netId={view.focusedNetId} close={() => setAdding(null)} />}{adding?.kind === 'hole' && <MountingHoleDialog project={source} boardId={boardId} at={adding.at} hole={adding.hole} close={() => setAdding(null)} />}{dialog?.kind === 'manufacture' && <ManufactureDialog projectId={source.id} boardId={boardId} initial={dialog.tab} close={() => setDialog(null)} />}
    {layerMenu && <LayerMenu layer={layerMenu.layer} x={layerMenu.x} y={layerMenu.y} view={view} changeView={changeView} properties={() => selectLayer(layerMenu.layer, true)} stackup={() => showDialog({ kind: 'setup', tab: 'stackup' })} close={() => setLayerMenu(null)} />}
    {outlineMenu && <ContextMenu x={outlineMenu.x} y={outlineMenu.y} title={`Corner ${outlineMenu.corner + 1} of the outline`} close={() => setOutlineMenu(null)} items={[
      ...[0, 1, 2, 3, 5, 10].map((radius) => ({ label: radius ? `Round it · R${radius} mm` : 'Sharp corner', on: (outline.draft.radii[outlineMenu.corner] ?? 0) === radius, run: () => outline.round(outlineMenu.corner, radius) })),
      { label: 'Another radius…', detail: 'In the outline panel', run: () => outline.selectCorner(outlineMenu.corner) },
      'separator',
      { label: 'Delete corner', hint: 'Del', disabled: outline.draft.points.length <= 3, run: () => outline.removeCorner(outlineMenu.corner) },
    ]} />}
    {menu && <ContextMenu x={menu.x} y={menu.y} close={() => setMenu(null)} {...boardMenu({ board: boardById(source, boardId).name, group: selection.filter((id) => pcb.placements[id]), part: partId ? { id: partId, name: project.parts.find((part) => part.id === partId)?.name ?? partId, placed: !!pcb.placements[partId], side: pcb.placements[partId]?.side, locked: !!pcb.placements[partId]?.locked } : null, copper, open: context, graphic: graphics.selected ? { id: graphics.selected.id, what: describePcbGraphic(graphics.selected), locked: !!graphics.selected.locked } : null,
      region: zones.selected && !partId && !copper && !graphics.selected ? { kind: zones.selected.kind, id: zones.selected.value.id, name: zones.selected.value.name, locked: !!zones.selected.value.locked, stale: zoneState.status !== 'current' } : null,
      hole: menuHole && !partId && !copper ? { id: menuHole.id, diameter: formatPcbLength(menuHole.diameter, pcbUnits(pcb)) } : null,
      copperCount: copperGroup.length, similar: similar.map(({ label, ids }) => ({ label, count: ids.length })), empty: !partId && !copper && !copperGroup.length && !graphics.selected && !zones.selected && !menuHole, can: { via: config.copperLayers.length > 1 && project.nets.length > 0, pour: project.nets.length > 0 } }, { selectSimilar: (index: number) => takeSimilar(similar[index]), editGraphic: () => showGraphics(true), lockGraphic: graphics.toggleLock, removeGraphic: graphics.remove, properties: toggleProperties, focus: focusSelection, rotate, flip, remove, lockPart, schematic: partId ? () => showOnSchematic(partId) : schematic, robot: () => { cancel(); if (partId) useApp.getState().revealInRobot(partId); else useApp.getState().setWorkspace('assembly'); }, fit, setup: () => showDialog({ kind: 'setup', tab: 'board' }),
      region: { properties: () => { changeView({ zonesPanel: false }); setRegionPanel(true); }, editOutline: zones.editBoundary, addCutout: zones.addCutout, lock: () => void zones.toggleLock(), rebuild: () => void zones.fill(), remove: () => void zones.remove() },
      hole: menuHole ? { edit: () => setAdding({ kind: 'hole', at: menuHole.at, hole: menuHole }), remove: () => removeHole(menuHole) } : undefined,
      align: (how) => void dispatch({ type: 'pcb.align', projectId: project.id, boardId, ids: selection.filter((id) => pcb.placements[id]), how } as never),
      add: addAt })} />}
  </div>;
}
