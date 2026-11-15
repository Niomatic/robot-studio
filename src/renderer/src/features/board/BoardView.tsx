import { CircuitBoard, X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { boardById, boardLayout, projectBoards, projectForBoard } from '@core/boards';
import { pcbPads, ratsnest, type PcbPad } from '@core/pcb';
import { pcbConfiguration, type PcbCopperLayer } from '@core/pcbConfiguration';
import type { PcbViewSettings } from '@core/pcbView';
import type { PcbTrace, PcbVia, Project, Vec2 } from '@core/types';
import { dispatch, useApp, useIssues, useLookup } from '@/state/store';
import { useSheetView } from '@/ui/useSheetView';
import { ContextMenu } from '@/ui/ContextMenu';
import { boardMenu } from './boardMenu';
import { BoardActions } from './BoardActions';
import { BoardCanvasTools } from './BoardCanvasTools';
import { BoardContext } from './BoardContext';
import { BoardNavigator } from './BoardNavigator';
import { BoardSheet } from './BoardSheet';
import { BoardToolbar } from './BoardToolbar';
import { boardCamera, boardDrawingBounds } from './boardCamera';
import { boardFocusBounds, type BoardFocus } from './boardFocus';
import { placementEditConflict } from './boardEditSource';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import { useFootprintDrag } from './useFootprintDrag';
import { useBoardRouting } from './useBoardRouting';
import { BoardNameDialog } from './dialogs/BoardNameDialog';
import { BoardSetupDialog, type BoardSetupTab } from './dialogs/BoardSetupDialog';
import { ManufactureDialog } from './dialogs/ManufactureDialog';
import './board.css';
import './dialogs/boardDialogs.css';

const Pcb3D = lazy(() => import('./three/Pcb3D').then((module) => ({ default: module.Pcb3D })));
const snap = (value: number) => Math.round(value * 2) / 2;
type Dialog = { kind: 'setup'; tab: BoardSetupTab } | { kind: 'name'; boardId?: string } | { kind: 'manufacture'; tab: 'drc' | 'fabrication' | 'model' };

/** Every selected board is one document shared by 2D design, 3D review and native output. */
export function BoardView() {
  const source = useApp((state) => state.project)!, selected = useApp((state) => state.boardId);
  const boardId = projectBoards(source).some((board) => board.id === selected) ? selected! : boardById(source).id;
  return <BoardEditor key={source.id + ':' + boardId} source={source} boardId={boardId} />;
}

function BoardEditor({ source, boardId }: { source: Project; boardId: string }) {
  const lookup = useLookup(), allIssues = useIssues();
  const view = useApp((state) => state.pcbView), changeView = useApp((state) => state.setPcbView);
  const selection = useApp((state) => state.selection), select = useApp((state) => state.select), setBoardId = useApp((state) => state.setBoardId);
  const project = useMemo(() => projectForBoard(source, boardId), [source, boardId]);
  const { pcb } = project, config = pcbConfiguration(pcb), remembered = boardCamera(source.id, boardId);
  const sheet = useSheetView(remembered, { min: .05, max: 80 });
  const [tool, setTool] = useState<'select' | 'route'>('select'), [copperRecord, setCopperRecord] = useState<PcbTrace | PcbVia | null>(null);
  const copper = copperRecord?.id ?? null;
  const setCopper = (id: string | null) => setCopperRecord(id ? pcb.traces.find((item) => item.id === id) ?? pcb.vias.find((item) => item.id === id) ?? null : null);
  const [cursor, setCursor] = useState<Vec2 | null>(null), [properties, setProperties] = useState(false), [dialog, setDialog] = useState<Dialog | null>(null);
  const [navigator, setNavigator] = useState(true), [focusTarget, setFocusTarget] = useState<BoardFocus | null>(null);
  const [viewRevision, setViewRevision] = useState(remembered.revision);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const routing = useBoardRouting(boardId), drag = useFootprintDrag(project, sheet.view.k, boardId);
  const locked = drag.active || drag.saving || routing.saving;
  const pads = useMemo(() => pcbPads(drag.live, lookup), [drag.live, lookup]);
  const rats = useMemo(() => ratsnest(drag.live, lookup), [drag.live, lookup]);
  const problems = useMemo(() => allIssues.filter((issue) => issue.code.startsWith('pcb.') && issue.severity === 'error' && (!issue.boardId || issue.boardId === boardId)), [allIssues, boardId]);
  const partId = selection.length === 1 && project.parts.some((part) => part.id === selection[0]) ? selection[0] : null;
  const placed = Object.keys(pcb.placements).length;
  const context = properties;
  const focusedNet = project.nets.find((net) => net.id === view.focusedNetId);
  const grid = sheet.view.k < 5 ? 10 : sheet.view.k > 20 ? 1 : 5;

  const cancel = () => { drag.cancel(); routing.cancel(); sheet.endPan(); setCursor(null); };
  const setMode = (mode: '2d' | '3d') => { if (locked) return; cancel(); changeView({ mode }); };
  const focus = (target: BoardFocus) => { if (locked) return; cancel(); changeView({ mode: '2d' }); setFocusTarget(target); };
  const focusSelection = () => { const target: BoardFocus | null = partId ? { kind: 'part', id: partId } : copper ? { kind: 'copper', id: copper } : focusedNet ? { kind: 'net', id: focusedNet.id } : null; if (target) focus(target); };
  useEffect(() => {
    if (!focusTarget || view.mode !== '2d') return;
    const rect = sheet.ref.current?.getBoundingClientRect(), bounds = boardFocusBounds(project, lookup, focusTarget);
    setFocusTarget(null);
    if (!rect || !bounds) return;
    remembered.fitted = true;
    const w = bounds.x1 - bounds.x0, h = bounds.y1 - bounds.y0;
    const k = Math.max(.05, Math.min(20, (rect.width - 72) / w, (rect.height - 130) / h));
    sheet.setView({ k, x: (rect.width - w * k) / 2 - bounds.x0 * k, y: (rect.height - h * k) / 2 - bounds.y0 * k + 22 });
  }, [focusTarget, view.mode, project, lookup]);
  useEffect(() => { drag.cancel(); routing.cancel(); sheet.endPan(); setCursor(null); setTool('select'); }, [view.mode]);
  useEffect(() => { if (copperRecord && JSON.stringify(pcb.traces.find((item) => item.id === copper) ?? pcb.vias.find((item) => item.id === copper)) !== JSON.stringify(copperRecord)) setCopperRecord(null); }, [pcb, copperRecord, copper]);
  const fit = useCallback(() => {
    if (drag.active || drag.saving) return;
    const rect = sheet.ref.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    const b = boardDrawingBounds(project, lookup), width = b.x1 - b.x0, height = b.y1 - b.y0;
    const k = Math.min(30, Math.max(.01, Math.min((rect.width - 48) / width, (rect.height - 58) / height)));
    sheet.setView({ k, x: (rect.width - width * k) / 2 - b.x0 * k, y: (rect.height - height * k) / 2 - b.y0 * k });
  }, [project, lookup, drag.active, drag.saving, sheet.ref]);
  useEffect(() => { if (view.mode === '2d' && !remembered.fitted && !focusTarget) { const frame = requestAnimationFrame(() => { remembered.fitted = true; fit(); }); return () => cancelAnimationFrame(frame); } }, [view.mode, fit, remembered, focusTarget]);
  const zoom = (factor: number) => {
    if (locked) return;
    const rect = sheet.ref.current?.getBoundingClientRect(); if (!rect) return;
    const k = Math.max(.05, Math.min(80, sheet.view.k * factor)), x = rect.width / 2, y = rect.height / 2;
    sheet.setView({ k, x: x - (x - sheet.view.x) * k / sheet.view.k, y: y - (y - sheet.view.y) * k / sheet.view.k });
  };
  const activate = (layer: PcbCopperLayer) => { if (locked) return; routing.setLayer(layer, cursor ?? undefined); if (view.hiddenLayers.includes(layer)) changeView({ hiddenLayers: view.hiddenLayers.filter((item) => item !== layer) }); };
  const pickPart = (id: string) => { setCopper(null); select([id]); };
  const pickNet = (id: string | null) => { if (locked) return; cancel(); setCopper(null); select([]); changeView({ focusedNetId: id, ...(id ? { mode: '2d' } : {}) }); };
  const schematic = () => { cancel(); const state = useApp.getState(); state.setSchematicView({ section: 'boards', boardId }); state.setWorkspace('schematic'); };
  const place = async (id: string) => {
    if (locked) return;
    const current = useApp.getState().project, guard = { projectId: source.id, boardId };
    const conflict = placementEditConflict(current, guard, id, null);
    if (conflict || !current) return useApp.getState().toast('info', conflict ?? 'The project changed.');
    const board = boardLayout(current, boardId);
    const result = await dispatch({ type: 'pcb.place', ...guard, partId: id, x: board.width / 2, y: board.height / 2, rotation: 0, side: 'top', expected: null });
    if (result && useApp.getState().project?.id === source.id) pickPart(id);
  };
  const rotate = () => {
    const before = partId && pcb.placements[partId];
    if (!before || !partId || locked) return;
    void dispatch({ type: 'pcb.place', projectId: source.id, boardId, partId, ...before, rotation: before.rotation + 90, expected: before });
  };
  const remove = () => {
    if (locked || routing.draft) return;
    if (copper && copperRecord) { void dispatch({ type: 'pcb.trace.remove', projectId: source.id, boardId, ids: [copper], expected: { [copper]: copperRecord } }); setCopper(null); }
    else if (partId && pcb.placements[partId]) void dispatch({ type: 'pcb.unplace', projectId: source.id, boardId, partId, expected: pcb.placements[partId] });
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('[role=dialog]') || target?.isContentEditable || target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || locked) return;
      if (event.key === '2' || event.key === '3') { event.preventDefault(); event.stopImmediatePropagation(); setMode(event.key === '2' ? '2d' : '3d'); return; }
      if (view.mode !== '2d') return;
      if (event.key.toLowerCase() === 's' && event.shiftKey && !routing.draft) { event.preventDefault(); changeView({ singleLayer: !view.singleLayer }); }
      else if (event.key.toLowerCase() === 'f') { event.preventDefault(); fit(); }
      else if (event.key.toLowerCase() === 'r') { event.preventDefault(); rotate(); }
      else if (event.key.toLowerCase() === 'x') { event.preventDefault(); routing.cancel(); setTool('route'); }
      else if (event.key.toLowerCase() === 'v') { event.preventDefault(); if (routing.draft) routing.via(cursor ?? undefined); else setTool('select'); }
    };
    const escape = () => { cancel(); setTool('select'); if (view.focusedNetId) changeView({ focusedNetId: null }); };
    window.addEventListener('keydown', key, true); window.addEventListener('rs:escape', escape); window.addEventListener('rs:pcb-delete', remove);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('rs:escape', escape); window.removeEventListener('rs:pcb-delete', remove); };
  });
  const at = (event: { clientX: number; clientY: number }): Vec2 => { const [x, y] = sheet.toSheet(event.clientX, event.clientY); return [snap(x), snap(y)]; };
  const move = (event: ReactPointerEvent) => { const next = at(event); setCursor((before) => before?.[0] === next[0] && before[1] === next[1] ? before : next); if (!drag.move(event)) sheet.movePan(event); };
  const up = (event: ReactPointerEvent) => { if (drag.end(event)) return; if (sheet.endPan() !== 'click') return; if (routing.draft) routing.corner(at(event)); else { select([]); setCopper(null); setProperties(false); } };
  const footprint = (event: ReactPointerEvent, id: string) => { if (event.button !== 0 || tool !== 'select' || locked || routing.draft) return; event.stopPropagation(); pickPart(id); drag.begin(event, id); };
  const pad = (item: PcbPad) => { if (locked) return; if (tool === 'route') routing.pad(item); else pickPart(item.partId); };
  const showDialog = (next: Dialog) => { cancel(); setDialog(next); };
  const preset = (next: PcbViewSettings['view']) => { remembered.revision++; setViewRevision(remembered.revision); changeView({ view: next }); };
  // Properties are asked for (brief 129) — by the toolbar, the canvas tools and the right-click menu, all through here.
  const toggleProperties = () => { setProperties(!context); };
  // Right-click: the menu of the component under the pointer, else of what is selected, else of the board (brief 123).
  const openMenu = (event: { preventDefault(): void; clientX: number; clientY: number; target: EventTarget }) => {
    event.preventDefault();
    if (locked || routing.draft || tool !== 'select') return;
    const id = (event.target as Element).closest('[data-footprint]')?.getAttribute('data-footprint');
    if (id) pickPart(id);
    setMenu({ x: event.clientX, y: event.clientY });
  };
  return <div className="pcb-workspace">
    <BoardToolbar name={boardById(source, boardId).name} boardId={boardId} mode={view.mode} setMode={setMode} navigator={() => setNavigator(!navigator)} navigatorOpen={navigator} propertiesOpen={context} setup={() => showDialog({ kind: 'setup', tab: 'board' })} properties={toggleProperties}><BoardActions projectId={source.id} boardId={boardId} placed={placed} routed={!!pcb.traces.length} disabled={locked || !!routing.draft} manufacture={(tab) => showDialog({ kind: 'manufacture', tab })} /></BoardToolbar>
    <div className="pcb-workarea">{navigator && <BoardNavigator project={source} local={project} boardId={boardId} lookup={lookup} view={view} selection={selection} focusedNetId={view.focusedNetId} pickNet={pickNet} focusNet={(id) => { pickNet(id); focus({ kind: 'net', id }); }} focusPart={(id) => { pickPart(id); focus({ kind: 'part', id }); }} pickBoard={(id) => { cancel(); setBoardId(id); }} changeView={changeView} activate={activate} pickPart={pickPart} placePart={(id) => void place(id)} create={() => showDialog({ kind: 'name' })} rename={(id) => showDialog({ kind: 'name', boardId: id })} setup={() => showDialog({ kind: 'setup', tab: 'stackup' })} schematic={schematic} />}
      <main className={'pcb-editor ' + (view.mode === '2d' ? 'design' : 'review')}>
        {view.mode === '2d' ? <svg ref={sheet.ref} className="pcb-sheet" aria-label="PCB design canvas" onPointerDown={(event) => { if (!locked) sheet.beginPan(event); }} onWheel={(event) => { if (!locked) sheet.onWheel(event); }} onContextMenu={openMenu} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.cancel(); sheet.endPan(); }} onLostPointerCapture={() => { drag.cancel(); sheet.endPan(); }} onDoubleClick={() => { if (routing.draft) routing.finish(); }}><defs><pattern id="pcb-screen-grid" x={sheet.view.x} y={sheet.view.y} width={grid * sheet.view.k} height={grid * sheet.view.k} patternUnits="userSpaceOnUse"><circle cx={0} cy={0} r={.7} fill="var(--pcb-grid)" /></pattern></defs><rect width="100%" height="100%" fill="url(#pcb-screen-grid)" /><g transform={sheet.transform}><BoardSheet project={drag.live} lookup={lookup} pads={pads} rats={rats} view={view} selection={selection} copper={copper} draft={routing.draft} cursor={cursor} marks={problems.filter((issue) => issue.board)} scale={sheet.view.k} onFootprint={footprint} onPad={pad} onCopper={(id) => { if (!locked) { setCopper(id); select([]); } }} /></g></svg> : <Suspense fallback={<div className="pcb-loading" role="status">Preparing 3D board…</div>}><Pcb3D project={source} boardId={boardId} lookup={lookup} selection={selection} onSelect={pickPart} view={view.view} viewRevision={viewRevision} xray={view.xray} showBodies={view.showComponents} showCopper={view.showCopper} showHoles={view.showHoles} showReferences={view.showReferences} visibleLayers={config.copperLayers.filter((layer) => !view.hiddenLayers.includes(layer))} /></Suspense>}
        <BoardCanvasTools view={view} tool={tool} locked={locked} draft={!!routing.draft} placed={!!partId && !!pcb.placements[partId]} selected={!!partId || !!copper} setTool={(next) => { routing.cancel(); setTool(next); }} rotate={rotate} remove={remove} zoom={zoom} fit={fit} focus={focusSelection} properties={toggleProperties} propertiesOpen={context} singleLayer={() => changeView({ singleLayer: !view.singleLayer })} preset={preset} exportModel={() => showDialog({ kind: 'manufacture', tab: 'model' })} />
        {view.mode === '2d' && focusedNet && !routing.draft && <div className="pcb-net-highlight" role="status"><i style={{ background: 'var(--accent)' }} />Highlighting <b>{focusedNet.name}</b><button className="icon-btn" title="Clear net highlight (Esc)" aria-label="Clear net highlight" onClick={() => pickNet(null)}><X size={12} /></button></div>}
        {view.mode === '2d' && !placed && <div className="pcb-onboarding"><CircuitBoard size={24} /><h3>Place this board’s components</h3><p>Open Components to place assigned modules. Add or assign parts in Schematic.</p><button className="btn sm" onClick={schematic}>Open Schematic</button></div>}
        {view.mode === '2d' && <div className={'pcb-canvas-hint ' + (routing.draft ? 'live' : '')}>{routing.draft ? <><b>{routing.draft.net}</b> · {boardLayerName(routing.layer)} · {routing.draft.width} mm · click corners · V: through via · same-net pad: finish · Esc: cancel <button onClick={() => routing.finish()}>Finish path</button></> : tool === 'route' ? 'Click a connected pad to start · 0.5 mm corner grid · Esc cancels' : 'Drag components · R rotates · X routes copper · wheel zooms · drag empty space to pan'}</div>}
      </main>{context && <BoardContext project={source} boardId={boardId} lookup={lookup} partId={partId} copperId={copper} focus={focusSelection} close={() => { setProperties(false); setCopper(null); select([]); }} setup={() => showDialog({ kind: 'setup', tab: 'board' })} schematic={schematic} robot={() => { cancel(); useApp.getState().setWorkspace('assembly'); }} remove={remove} />}</div>
    <footer className="pcb-statusbar"><div className="pcb-layer-strip">{config.copperLayers.map((layer) => <button aria-pressed={view.activeLayer === layer} className={view.activeLayer === layer ? 'active' : ''} key={layer} disabled={locked} onClick={() => activate(layer)}><i style={{ background: boardLayerColor(layer), opacity: view.hiddenLayers.includes(layer) ? .3 : 1 }} />{boardLayerName(layer)}</button>)}</div>{view.mode === '2d' && <span className="pcb-coordinate">X {cursor?.[0].toFixed(1) ?? '—'}　Y {cursor?.[1].toFixed(1) ?? '—'} mm</span>}<span>Snap 0.5 mm</span><span>{placed} placed · {rats.length} open</span><button onClick={() => showDialog({ kind: 'manufacture', tab: 'drc' })}>{problems.length} local findings ↗</button><span>{pcb.width} × {pcb.height} × {config.stackup.thickness} mm</span></footer>
    {dialog?.kind === 'setup' && <BoardSetupDialog project={source} boardId={boardId} initialTab={dialog.tab} close={() => setDialog(null)} />}{dialog?.kind === 'name' && <BoardNameDialog project={source} boardId={dialog.boardId} close={() => setDialog(null)} />}{dialog?.kind === 'manufacture' && <ManufactureDialog projectId={source.id} boardId={boardId} initial={dialog.tab} close={() => setDialog(null)} />}
    {menu && <ContextMenu x={menu.x} y={menu.y} close={() => setMenu(null)} {...boardMenu({ board: boardById(source, boardId).name, part: partId ? { id: partId, name: project.parts.find((part) => part.id === partId)?.name ?? partId, placed: !!pcb.placements[partId] } : null, copper, open: context }, { properties: toggleProperties, focus: focusSelection, rotate, remove, schematic, robot: () => { cancel(); useApp.getState().setWorkspace('assembly'); }, fit, setup: () => showDialog({ kind: 'setup', tab: 'board' }) })} />}
  </div>;
}
