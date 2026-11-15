import { LayoutGrid, Minus, PanelRight, Plus, Rows3, Scan, Spline } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { boardById } from '@core/boards';
import { boardSheets } from '@core/schematicSheets';
import { SCH, canTurn, symbolLayout, symbolTurn } from '@core/schematic';
import { pinTouches } from '@core/schematicConnect';
import type { PinRef, Vec2 } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { useSheetView } from '@/ui/useSheetView';
import { NetLines } from '@/features/wiring/NetLines';
import { NetList } from '@/features/wiring/NetList';
import { SymbolBox } from '@/features/wiring/SymbolBox';
import { useSymbolDrag } from '@/features/wiring/useSymbolDrag';
import { useWireDrag } from '@/features/wiring/useWireDrag';
import { WireEditor } from '@/features/wiring/WireEditor';
import { AvatarPeek } from '@/features/wiring/AvatarPeek';
import { sheetMenu } from '@/features/wiring/sheetMenu';
import type { SchematicManageTarget } from '@/features/wiring/schematicUi';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';
import { endOf, netViews, pinKey, sheetExtent, sheetSymbols, wiredPins, type NetView } from '@/features/wiring/wiringModel';
import { frameSchematic } from '@/features/wiring/schematicCamera';
import { projectForSchematicScope, scopeKey, type SchematicScope } from '@core/schematicScope';
import '@/features/wiring/sheetView.css';

const places = new Map<string, { x: number; y: number; k: number; fitted: boolean }>();

/** A board-local drawing; wire identities and remote endpoints stay global. */
export function SchematicSheet({ scope, boardId, name, connections, place, customize, manage }: { scope?: SchematicScope; boardId?: string; name: string; connections: boolean; place(): void; customize(target: SchematicAppearanceTarget): void; manage(target: SchematicManageTarget): void }) {
  const project = useApp((s) => s.project)!;
  const target: SchematicScope = scope ?? (boardId === 'unassigned' ? { kind: 'modules' } : { kind: 'board', boardId: boardById(project, boardId).id, sheetId: boardSheets(project, boardId)[0].id });
  const targetKey = scopeKey(target);
  const editable = target.kind === 'board';
  const selection = useApp((s) => s.selection);
  const selectionKey = JSON.stringify(selection);
  const selectedNet = useApp((s) => s.selectedNet);
  const select = useApp((s) => s.select);
  const selectNet = useApp((s) => s.selectNet);
  const details = useApp((s) => s.details);
  const setDetails = useApp((s) => s.setDetails);
  // True for a moment after a part was picked on the sheet itself: it is in view already, so the sheet stays where it is.
  const pickedHere = useRef(false);
  const agentTouched = useApp((s) => s.agentTouched);
  const lookup = useLookup();
  const key = `${project.id}:${targetKey}:eda-v4`;
  if (!places.has(key)) places.set(key, { x: 280, y: 90, k: 1, fitted: false });
  const remembered = places.get(key)!;
  const sheet = useSheetView(remembered, { min: Number.MIN_VALUE, max: 3 });
  const drag = useSymbolDrag(sheet.view.k);
  const wireDrag = useWireDrag(sheet.view.k);
  const [allPins, setAllPins] = useState(!editable);
  const [from, setFrom] = useState<PinRef | null>(null);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; title: string; items: MenuItem[] } | null>(null);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const openCode = useApp((s) => s.openCode);
  const [flash, setFlash] = useState<string[]>([]);
  const local = useMemo(() => projectForSchematicScope(project, lookup, target), [project, lookup, targetKey]);
  const symbols = useMemo(() => sheetSymbols(local, lookup, allPins, drag.moved), [local, lookup, allPins, drag.moved]);
  // While a wire is dragged the sheet is drawn with the moved run, as it will be stored.
  const drawing = useMemo(() => wireDrag.preview ? { ...project, schematicWires: { ...project.schematicWires, [wireDrag.preview.netId]: wireDrag.preview.wires } } : project, [project, wireDrag.preview]);
  const routed = useMemo(() => netViews(drawing, lookup, symbols), [drawing, lookup, symbols]);
  // While a symbol is dragged the wires of the other nets stay where the person sees them: a pin can come to
  // rest on one (brief 136), and they do not dodge the symbol on its way. Only the moved symbol's own nets follow it.
  const resting = useRef<NetView[]>([]);
  const movedId = drag.moved?.id;
  const nets = useMemo(() => {
    if (!movedId) return routed;
    const kept = new Map(resting.current.map((view) => [view.net.id, view]));
    return routed.map((view) => view.net.nodes.some((node) => node.partId === movedId) ? view : kept.get(view.net.id) ?? view);
  }, [routed, movedId]);
  const touches = useMemo(() => {
    const moved = movedId ? symbols.find((sym) => sym.part.id === movedId) : undefined;
    return moved ? pinTouches(moved, symbols, resting.current) : [];
  }, [symbols, movedId]);
  const editing = editable && !from ? nets.find((view) => view.net.id === selectedNet && view.links.length) : undefined;
  const wired = useMemo(() => wiredPins(project), [project]);
  const strong = hovered ?? selectedNet;
  const lit = useMemo(() => {
    const net = strong && project.nets.find((n) => n.id === strong);
    return net ? new Set(net.nodes.map(pinKey)) : null;
  }, [strong, project.nets]);

  useEffect(() => {
    if (!agentTouched.ids.length) return;
    setFlash(agentTouched.ids);
    const timer = window.setTimeout(() => setFlash([]), 1600);
    return () => window.clearTimeout(timer);
  }, [agentTouched]);
  useEffect(() => {
    const cancel = () => { setFrom(null); setCursor(null); drag.cancel(); wireDrag.cancel(); };
    window.addEventListener('rs:escape', cancel);
    return () => window.removeEventListener('rs:escape', cancel);
  }, []);
  useEffect(() => {
    if (from && !endOf(symbols, from)) { setFrom(null); setCursor(null); }
  }, [symbols, from]);

  const viewport = () => {
    const bounds = sheet.ref.current?.getBoundingClientRect();
    if (!bounds?.width) return null;
    const nav = sheet.ref.current?.closest('.schematic-stage')?.querySelector('.schematic-nav')?.getBoundingClientRect();
    // Nothing is allowed for on the right: the Details panel lies over the sheet and never moves it (brief 129).
    return { width: bounds.width, height: bounds.height, left: nav ? nav.right - bounds.left + 24 : 24, right: 24 };
  };
  const frame = useCallback((mode: 'read' | 'fit') => {
    const box = sheetExtent(symbols), visible = viewport();
    if (box && visible) sheet.setView(frameSchematic(box, visible, mode));
  }, [symbols, sheet]);
  useEffect(() => {
    if (remembered.fitted || !symbols.length) return;
    remembered.fitted = true; frame('read');
  }, [frame, remembered, symbols.length]);
  const focus = (ids: string[]) => {
    const chosen = symbols.filter((sym) => ids.includes(sym.part.id));
    const box = sheetExtent(chosen), visible = viewport();
    if (box && visible) sheet.setView(frameSchematic(box, visible, 'focus', sheet.view.k));
  };
  useEffect(() => {
    // Project broadcasts recreate the array; only changed IDs should locate a part — and only a part picked
    // somewhere else (the navigator, another place, an agent): a click on the sheet must not make it jump (brief 129).
    if (!drag.moved && !pickedHere.current) focus(selection);
  }, [selectionKey]);
  useEffect(() => {
    const locate = (event: Event) => focus([(event as CustomEvent<string>).detail]);
    window.addEventListener('rs:schematic-focus', locate);
    return () => window.removeEventListener('rs:schematic-focus', locate);
  }, [symbols, sheet]);
  const zoom = (k: number) => {
    const visible = viewport();
    if (!visible) return;
    k = Math.max(Number.MIN_VALUE, Math.min(3, k));
    const x = (visible.left + visible.width - visible.right) / 2, y = visible.height / 2;
    sheet.setView({ k, x: x - (x - sheet.view.x) * k / sheet.view.k, y: y - (y - sheet.view.y) * k / sheet.view.k });
  };

  const onMove = (e: ReactPointerEvent) => {
    if (from) setCursor(sheet.toSheet(e.clientX, e.clientY));
    if (!wireDrag.move(e) && !drag.move(e)) sheet.movePan(e);
  };
  const onUp = () => {
    if (wireDrag.end() || drag.end(touches.map((touch) => [touch.pin, touch.to]))) return;
    if (sheet.endPan() !== 'click') return;
    select([]); selectNet(null); setFrom(null);
  };
  const pick = (id: string, additive: boolean) => {
    pickedHere.current = true;
    window.setTimeout(() => { pickedHere.current = false; }, 200);
    select([id], additive);
  };
  // Details are asked for (brief 129): from the dock, the right-click menu, D — or a double-click on a unit or a wire.
  const showDetails = (target: { part: string } | { net: string }, tab?: Parameters<typeof setDetails>[1]) => {
    if ('part' in target) pick(target.part, false); else selectNet(target.net);
    setDetails(true, tab);
  };
  const onDouble = (e: React.MouseEvent) => {
    const hit = e.target as Element;
    // A pin is clicked to connect it: two clicks on one are not a question about its part.
    if (hit.closest('.pin')) return;
    const part = hit.closest('[data-part-id]')?.getAttribute('data-part-id');
    const net = hit.closest('[data-net-id]')?.getAttribute('data-net-id');
    if (part) showDetails({ part }); else if (net) showDetails({ net });
  };
  const onPin = async (ref: PinRef) => {
    if (!from) { setFrom(ref); setCursor(null); return; }
    const start = from;
    setFrom(null); setCursor(null);
    if (pinKey(start) !== pinKey(ref)) await dispatch({ type: 'net.connect', pins: [start, ref] });
  };
  // A wire or a net's label clicked while a connection is drawn from a pin joins that pin to the net (brief 136).
  const onNet = (id: string) => {
    if (!from) { selectNet(id); return; }
    const start = from;
    setFrom(null); setCursor(null);
    void dispatch({ type: 'net.connect', pins: [start], net: id });
  };
  // Turning a two-terminal symbol a quarter turn (brief 138): it stays where it stands, and a pin that comes to rest
  // on a pin or a wire by the turn joins it, as when the symbol is dropped there — one step.
  const turn = (ids: string[], by: number) => {
    for (const id of ids) {
      const sym = symbols.find((item) => item.part.id === id);
      if (!sym || !canTurn(sym.def)) continue;
      const rotation = (symbolTurn(sym.part) + by + 360) % 360;
      const turned = { ...sym, layout: symbolLayout(sym.def, undefined, false, rotation as 0 | 90 | 180 | 270) };
      void dispatch({ type: 'schematic.move', id, x: sym.x, y: sym.y, rotation, connect: pinTouches(turned, symbols, nets).map((touch) => [touch.pin, touch.to]) });
    }
  };
  const turnRef = useRef(turn);
  turnRef.current = turn;
  useEffect(() => {
    if (!editable) return;
    const onTurn = (event: Event) => turnRef.current(useApp.getState().selection, (event as CustomEvent<number>).detail);
    window.addEventListener('rs:schematic-turn', onTurn);
    return () => window.removeEventListener('rs:schematic-turn', onTurn);
  }, [editable]);
  const fromEnd = from ? endOf(symbols, from) : null;
  const peeked = peek ? symbols.find((sym) => sym.part.id === peek) : undefined;
  // Right-click: the menu of what is under the pointer (brief 123).
  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setFrom(null); setCursor(null);
    setMenu({ x: e.clientX, y: e.clientY, ...sheetMenu(project, e.target as Element, {
      editable, allPins, customize, manage,
      details: showDetails,
      showIn3D: (id) => { select([id]); setWorkspace('assembly'); },
      openCode: (id) => { const sym = symbols.find((item) => item.part.id === id); if (sym?.code) openCode({ partId: id, path: sym.code.path, line: 1 }); },
      programmable: (id) => !!symbols.find((item) => item.part.id === id)?.code,
      turn: (id) => turn([id], 90),
      turnable: (id) => canTurn(symbols.find((item) => item.part.id === id)?.def),
      selectNet,
      routeAutomatically: (net) => void dispatch({ type: 'schematic.wires.set', net, wires: null }),
      add: place,
      tidy: () => target.kind === 'board' && void dispatch({ type: 'schematic.arrange', boardId: target.boardId, sheetId: target.sheetId }),
      fit: () => frame('fit'),
      actualSize: () => zoom(1),
      togglePins: () => setAllPins(!allPins),
    }) });
  };
  return <>
    <svg ref={sheet.ref} className={`sheet schematic-circuit-sheet ${editable ? '' : 'schematic-device-view'}`} aria-label={`${name} schematic`} onWheel={sheet.onWheel} onContextMenu={openMenu} onDoubleClick={onDouble} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.cancel(); wireDrag.cancel(); sheet.endPan(); }}>
      <defs><pattern id="schematic-grid-minor" width={SCH.grid} height={SCH.grid} patternUnits="userSpaceOnUse"><path d={`M${SCH.grid},0H0V${SCH.grid}`} fill="none" stroke="var(--sch-grid)" strokeWidth={0.6} /></pattern><pattern id="schematic-grid" width={SCH.grid * 5} height={SCH.grid * 5} patternUnits="userSpaceOnUse"><rect width={SCH.grid * 5} height={SCH.grid * 5} fill="url(#schematic-grid-minor)" /><path d={`M${SCH.grid * 5},0H0V${SCH.grid * 5}`} fill="none" stroke="var(--sch-grid-major)" strokeWidth={0.65} /></pattern></defs>
      <g transform={sheet.transform}>
        <rect x={-20000} y={-20000} width={40000} height={40000} fill="url(#schematic-grid)" onPointerDown={sheet.beginPan} />
        {nets.map((view) => <NetLines key={view.net.id} view={view} strong={strong === view.net.id} faded={!!strong && strong !== view.net.id} onPick={() => onNet(view.net.id)} onHover={(over) => setHovered(over ? view.net.id : null)} />)}
        {symbols.map((sym) => <SymbolBox key={sym.part.id} sym={sym} selected={selection.includes(sym.part.id)} flash={flash.includes(sym.part.id)} wired={wired} from={from} lit={lit} hidden={(sym.def.pins?.length ?? 0) - sym.layout.pins.length} onGrab={(e) => { e.stopPropagation(); pick(sym.part.id, e.shiftKey || e.ctrlKey); if (editable) { resting.current = nets; drag.begin(e, sym.part.id, sym); } }} onPin={(ref) => void onPin(ref)} onPeek={(over) => setPeek(over ? sym.part.id : null)} onCode={sym.code ? () => openCode({ partId: sym.part.id, path: sym.code!.path, line: 1 }) : undefined} />)}
        {touches.map((touch) => <circle key={pinKey(touch.pin)} className="pin-touch" cx={touch.x} cy={touch.y} r={9}><title>{`${pinKey(touch.pin)} joins ${touch.label}`}</title></circle>)}
        {peeked && !drag.moved && <AvatarPeek sym={peeked} scale={sheet.view.k} />}
        {editing && <WireEditor view={editing} onGrab={(e, link, segment) => wireDrag.begin(e, editing, link, segment)} />}
        {fromEnd && cursor && <path className="rubber" d={`M${fromEnd.x},${fromEnd.y}H${(fromEnd.x + cursor[0]) / 2}V${cursor[1]}H${cursor[0]}`} fill="none" />}
      </g>
    </svg>
    {!symbols.length && <div className="schematic-empty"><Rows3 size={30} /><h2>{editable ? 'This sheet is ready for its first component' : `No ${target.kind} in this group yet`}</h2><p>{editable ? 'Add a component to this page, or organise existing parts between sheets.' : 'Add a real device from the library. Its connections use the same robot project.'}</p><button className="btn primary" onClick={place}><Plus size={14} />Add to electronics</button></div>}
    {connections && <NetList views={nets} selected={selectedNet} onPick={selectNet} onHover={setHovered} />}
    <div className="schematic-sheet-title"><strong>{name}</strong><span>{target.kind === 'board' ? `${target.boardId} / ${target.sheetId}` : 'Predefined device connections'} · {symbols.length} components{target.kind === 'modules' ? ' · Read-only pinouts' : ''}</span></div>
    <div className="schematic-sheet-dock"><button className={`btn sm ${allPins ? 'active' : ''}`} title="Show free pins for new connections" onClick={() => setAllPins(!allPins)}><Rows3 size={14} />{allPins ? 'All pins' : 'Connected pins'}</button>{target.kind === 'board' && <button className="btn sm" disabled={!symbols.length} onClick={() => void dispatch({ type: 'schematic.arrange', boardId: target.boardId, sheetId: target.sheetId })}><LayoutGrid size={14} />Tidy sheet</button>}{editing?.drawn && <button className="btn sm" title={`Route ${editing.net.name} automatically again, as if nobody had drawn it`} onClick={() => void dispatch({ type: 'schematic.wires.set', net: editing.net.id, wires: null })}><Spline size={14} />Route automatically</button>}{(selection.length > 0 || !!selectedNet) && <button className={`btn sm ${details ? 'active' : ''}`} title="Details of what is selected (D) — also by a double-click, or from its right-click menu" onClick={() => setDetails(!details)}><PanelRight size={14} />Details</button>}<button className="btn sm" disabled={!symbols.length} onClick={() => frame('fit')}><Scan size={14} />Fit view</button><div className="schematic-zoom"><button className="icon-btn" title="Zoom out" onClick={() => zoom(sheet.view.k / 1.25)}><Minus size={13} /></button><button title="Actual size (100%)" onClick={() => zoom(1)}>{Math.round(sheet.view.k * 100)}%</button><button className="icon-btn" title="Zoom in" onClick={() => zoom(sheet.view.k * 1.25)}><Plus size={13} /></button></div></div>
    <div className={`schematic-sheet-hint ${from || touches.length ? 'connecting' : ''}`}>{touches.length ? `Let go to connect ${touches.map((touch) => `${pinKey(touch.pin)} to ${touch.label}`).join(', ')}` : from ? `Connect ${pinKey(from)} · click another pin or a wire · Esc cancels` : editing ? `${editing.net.name}${editing.drawn ? ' · drawn by hand' : ''} · drag a wire to move it · Esc deselects` : editable ? 'Drag components · R turns a resistor or capacitor · click two pins to connect, or rest a pin on a pin or a wire' : 'Predefined device symbols · click two external pins to connect · scroll to zoom'}</div>
    {menu && <ContextMenu {...menu} close={() => setMenu(null)} />}
  </>;
}
