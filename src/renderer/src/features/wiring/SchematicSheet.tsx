import { Minus, PanelRight, Plus, Rows3, Scan, ShieldCheck, Spline, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { boardById, boardOfPart } from '@core/boards';
import { boardSheets } from '@core/schematicSheets';
import { SCH, canMirror, canTurn } from '@core/schematic';
import { isStandardId } from '@core/library/standard';
import { netPowerKind } from '@core/schematicDrawing';
import { ercSourceKey, type ErcViolation } from '@core/schematicErc';
import { wirePath } from '@core/schematicWires';
import { groupTouches, sheetFindings } from '@core/schematicConnect';
import type { PinRef, Vec2 } from '@core/types';
import { dispatch, useApp, useIssues, useLookup } from '@/state/store';
import { useSheetView } from '@/ui/useSheetView';
import { NetLines } from '@/features/wiring/NetLines';
import { NetList } from '@/features/wiring/NetList';
import { SymbolBox } from '@/features/wiring/SymbolBox';
import { useSymbolDrag } from '@/features/wiring/useSymbolDrag';
import { useWireDrag } from '@/features/wiring/useWireDrag';
import { WireEditor } from '@/features/wiring/WireEditor';
import { AvatarPeek } from '@/features/wiring/AvatarPeek';
import { sheetMenu } from '@/features/wiring/sheetMenu';
import { SheetNotes, useNoteDrag } from '@/features/wiring/SheetNotes';
import { SheetShapes, ShapePreview } from '@/features/wiring/SheetShapes';
import { SheetFrame } from '@/features/wiring/SheetFrame';
import { SheetDirectives } from '@/features/wiring/SheetDirectives';
import { BusPreview, SheetBuses } from '@/features/wiring/SheetBuses';
import type { SchematicBus } from '@core/schematicBuses';
import { directiveTag, directiveText, netDirectives, pairOf, pairPartners, withoutPair, withPair } from '@core/schematicDirectives';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { isBoxSymbol } from '@core/schematicSymbolEdits';
import { isComponent } from '@core/componentSpec';
import { frameGeometry } from '@core/schematicFrame';
import { shapeBox, type ShapeKind, type SheetShape } from '@core/schematicShapes';
import { boardLayout, projectBoards } from '@core/boards';
import { noteBox, type SchematicNote } from '@core/schematicNotes';
import type { SchematicDialog } from '@/features/wiring/SchematicDialogs';
import { boxTakes, useBoxSelect } from '@/features/wiring/useBoxSelect';
import { useSheetEditing } from '@/features/wiring/useSheetEditing';
import { SheetMarks, sheetMarks } from '@/features/wiring/SheetMarks';
import type { SchematicManageTarget } from '@/features/wiring/schematicUi';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';
import { endOf, netViews, pinKey, sheetExtent, sheetSymbols, wiredPins, type NetView } from '@/features/wiring/wiringModel';
import { frameSchematic } from '@/features/wiring/schematicCamera';
import { projectForSchematicScope, scopeKey, type SchematicScope } from '@core/schematicScope';
import '@/features/wiring/sheetView.css';
import { SheetSpotlight } from './SheetSpotlight';
import { settingNow } from '@/state/settings';

const places = new Map<string, { x: number; y: number; k: number; fitted: boolean }>();
/** A page without notes: one value, so that what depends on the notes is not worked out again. */
const NO_NOTES: readonly SchematicNote[] = [];
const NO_ERC: readonly ErcViolation[] = [];
const NO_SHAPES: readonly SheetShape[] = [];

/** A board-local drawing; wire identities and remote endpoints stay global. */
const NO_BUSES: SchematicBus[] = [];
/** The point square to `from` nearest `to`, on the grid: a bus runs across or down. */
const squareTo = (from: Vec2, to: Vec2): Vec2 => {
  const x = Math.round(to[0] / SCH.grid) * SCH.grid, y = Math.round(to[1] / SCH.grid) * SCH.grid;
  return Math.abs(x - from[0]) >= Math.abs(y - from[1]) ? [x, from[1]] : [from[0], y];
};

export function SchematicSheet({ scope, boardId, name, connections, place, customize, manage, open }: { scope?: SchematicScope; boardId?: string; name: string; connections: boolean; place(): void; customize(target: SchematicAppearanceTarget): void; manage(target: SchematicManageTarget): void; open(dialog: SchematicDialog): void }) {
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
  const setBoardId = useApp((s) => s.setBoardId);
  const issues = useIssues();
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
  const boxSelect = useBoxSelect(sheet.toSheet);
  const noteDrag = useNoteDrag(sheet.toSheet);
  const shapeDrag = useNoteDrag(sheet.toSheet);
  // Every pin is shown until the person asks for the connected ones only (the owner, 2026-11-15).
  const [allPins, setAllPins] = useState(() => settingNow('schematic.pins') === 'all');
  const [from, setFrom] = useState<PinRef | null>(null);
  // The corners of a wire being drawn from `from`, where the empty sheet was clicked (brief 166).
  const [bends, setBends] = useState<Vec2[]>([]);
  // A wire drawn with 45° corners (brief 166, S3b): Shift+Space switches while drawing, as in Altium; kept for the next wire.
  const [slant, setSlant] = useState(() => settingNow('schematic.wireCorners') === 'diagonal');
  const [note, setNote] = useState<string | null>(null);
  // A line, an arrow or a rectangle picked, and one being drawn from its first point (brief 166, S2).
  const [shape, setShape] = useState<string | null>(null);
  const [shaping, setShaping] = useState<{ kind: ShapeKind; from: Vec2 } | null>(null);
  // A bus being drawn (brief 166, S3b): its corners so far, and the bus whose line it is when it is drawn again.
  const [busing, setBusing] = useState<{ points: Vec2[]; id?: string } | null>(null);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; title: string; items: MenuItem[] } | null>(null);
  const [markAt, setMarkAt] = useState<string | null>(null);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const openCode = useApp((s) => s.openCode);
  const [flash, setFlash] = useState<string[]>([]);
  // The pointer on the sheet (where a paste lands), a right-button pan under way, and whether the menu its release brings is skipped.
  const pointer = useRef<Vec2 | null>(null);
  const rightPan = useRef(false);
  const skipMenu = useRef(false);
  const grabbed = useRef<string | null>(null);
  const local = useMemo(() => projectForSchematicScope(project, lookup, target), [project, lookup, targetKey]);
  const page = target.kind === 'board' ? boardSheets(project, target.boardId).find((item) => item.id === target.sheetId) : undefined;
  const notes = page?.notes ?? NO_NOTES, shapes = page?.shapes ?? NO_SHAPES, buses = page?.buses ?? NO_BUSES;
  const symbols = useMemo(() => sheetSymbols(local, lookup, allPins, drag.moved), [local, lookup, allPins, drag.moved]);
  const movedIds = drag.moved ? Object.keys(drag.moved) : [];
  const movedKey = movedIds.join(',');
  const offset = drag.offset;
  // While a wire is dragged the sheet is drawn with the moved run, as it will be stored; while several symbols are dragged
  // the runs drawn by hand between them move along, as they will.
  const drawing = useMemo(() => {
    let wires = project.schematicWires;
    if (wireDrag.preview) wires = { ...wires, [wireDrag.preview.netId]: wireDrag.preview.wires };
    if (movedIds.length > 1 && wires && (offset.dx || offset.dy)) {
      const group = new Set(movedIds);
      wires = Object.fromEntries(Object.entries(wires).map(([net, runs]) => [net, runs.map((run) => group.has(run.from.partId) && group.has(run.to.partId) ? { ...run, via: run.via.map(([x, y]): Vec2 => [x + offset.dx, y + offset.dy]) } : run)]));
    }
    return wires === project.schematicWires ? project : { ...project, schematicWires: wires };
  }, [project, wireDrag.preview, movedKey, offset.dx, offset.dy]);
  const routed = useMemo(() => netViews(drawing, lookup, symbols, buses), [drawing, lookup, symbols, buses]);
  // While symbols are dragged the wires of the other nets stay where the person sees them: a pin can come to
  // rest on one (brief 136), and they do not dodge the symbols on their way. Only the moved symbols' own nets follow.
  const resting = useRef<NetView[]>([]);
  const nets = useMemo(() => {
    if (!movedIds.length) return routed;
    const group = new Set(movedIds);
    const kept = new Map(resting.current.map((view) => [view.net.id, view]));
    return routed.map((view) => view.net.nodes.some((node) => group.has(node.partId)) ? view : kept.get(view.net.id) ?? view);
  }, [routed, movedKey]);
  const touches = useMemo(() => {
    const group = new Set(movedIds);
    const moved = symbols.filter((sym) => group.has(sym.part.id));
    return moved.length ? groupTouches(moved, symbols, resting.current) : [];
  }, [symbols, movedKey]);
  // What the sheet shows that it is not, and what the checks say of its parts: marked where it is (not while dragging).
  // KiCad's rule check marks the sheet while it is of the schematic as it stands (brief 166).
  const ercResult = useApp((s) => s.erc);
  const erc = useMemo(() => ercResult && ercResult.projectId === project.id && ercResult.key === ercSourceKey(project, lookup) ? ercResult.violations : NO_ERC, [ercResult, project, lookup]);
  const marks = useMemo(() => movedIds.length ? [] : sheetMarks(symbols, nets, editable ? sheetFindings(symbols, nets) : [], issues, erc), [symbols, nets, issues, movedKey, editable, erc]);
  const editing = editable && !from ? nets.find((view) => view.net.id === selectedNet && view.links.length) : undefined;
  const wired = useMemo(() => wiredPins(project), [project]);
  const strong = hovered ?? selectedNet;
  // The board's routing rules the sheet writes on its wires (brief 166, S3): a pair's half, a length.
  const routing = target.kind === 'board' ? boardLayout(project, target.boardId).routing : undefined;
  const directives = useMemo(() => new Map(nets.flatMap((view) => { const found = netDirectives(routing, view.net.id); return found ? [[view.net.id, directiveTag(found)] as const] : []; })), [nets, routing]);
  const lit = useMemo(() => {
    const net = strong && project.nets.find((n) => n.id === strong);
    return net ? new Set(net.nodes.map(pinKey)) : null;
  }, [strong, project.nets]);
  const edit = useSheetEditing({ project, symbols, nets, target, editable, pointer: () => pointer.current });

  useEffect(() => {
    // Only for what is left of the flash: a sheet opened later must not flash an old change again.
    const left = 1600 - (Date.now() - agentTouched.at);
    if (!agentTouched.ids.length || left <= 0) return;
    setFlash(agentTouched.ids);
    const timer = window.setTimeout(() => setFlash([]), left);
    return () => window.clearTimeout(timer);
  }, [agentTouched]);
  useEffect(() => {
    const cancel = () => { setFrom(null); setCursor(null); setBends([]); setNote(null); setShape(null); setShaping(null); setBusing(null); drag.cancel(); wireDrag.cancel(); boxSelect.cancel(); noteDrag.cancel(); shapeDrag.cancel(); };
    window.addEventListener('rs:escape', cancel);
    return () => window.removeEventListener('rs:escape', cancel);
  }, []);
  useEffect(() => {
    if (from && !endOf(symbols, from)) { setFrom(null); setCursor(null); setBends([]); }
  }, [symbols, from]);
  useEffect(() => { if (note && !notes.some((item) => item.id === note)) setNote(null); }, [notes, note]);
  // A part or a connection picked takes the place of a picked note: Delete then acts on what is picked now.
  useEffect(() => { if (selection.length || selectedNet) { setNote(null); setShape(null); } }, [selectionKey, selectedNet]);
  useEffect(() => { if (shape && !shapes.some((item) => item.id === shape)) setShape(null); }, [shapes, shape]);
  // Backspace takes back the last corner of a wire being drawn; Delete removes the note that is picked. Both before the
  // window's own Delete, which would remove the selected parts.
  useEffect(() => {
    if (!busing) return;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === 'Backspace') { setBusing((now) => now && now.points.length > 1 ? { ...now, points: now.points.slice(0, -1) } : now); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'Enter' && target.kind === 'board') {
        e.preventDefault(); e.stopPropagation();
        if (busing.points.length < 2) return;
        if (busing.id) void dispatch({ type: 'schematic.bus.set', boardId: target.boardId, sheetId: target.sheetId, id: busing.id, points: busing.points });
        else open({ kind: 'bus', boardId: target.boardId, sheetId: target.sheetId, points: busing.points });
        setBusing(null); setCursor(null);
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [busing, targetKey]);
  useEffect(() => {
    if (!from && !note && !shape) return;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (from && e.key === 'Backspace') { setBends((list) => list.slice(0, -1)); e.preventDefault(); e.stopPropagation(); }
      else if (from && e.code === 'Space' && e.shiftKey) { setSlant((on) => !on); e.preventDefault(); e.stopPropagation(); }
      else if (!from && (note || shape) && target.kind === 'board' && (e.key === 'Delete' || e.key === 'Backspace')) {
        if (note) void dispatch({ type: 'schematic.note.remove', boardId: target.boardId, sheetId: target.sheetId, ids: [note] });
        else void dispatch({ type: 'schematic.shape.remove', boardId: target.boardId, sheetId: target.sheetId, ids: [shape!] });
        setNote(null); setShape(null); e.preventDefault(); e.stopPropagation();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [from, note, shape, targetKey]);

  const viewport = () => {
    const bounds = sheet.ref.current?.getBoundingClientRect();
    if (!bounds?.width) return null;
    const nav = sheet.ref.current?.closest('.schematic-stage')?.querySelector('.schematic-nav')?.getBoundingClientRect();
    // Nothing is allowed for on the right: the Details panel lies over the sheet and never moves it (brief 129).
    return { width: bounds.width, height: bounds.height, left: nav ? nav.right - bounds.left + 24 : 24, right: 24 };
  };
  const frame = useCallback((mode: 'read' | 'fit') => {
    // The page's notes are part of what fits.
    const boxes = [sheetExtent(symbols), ...notes.map(noteBox), ...shapes.map(shapeBox), ...(page?.frame ? [frameGeometry(page.frame).outer] : [])].filter((box): box is NonNullable<typeof box> => !!box);
    const box = boxes.length ? { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) } : null;
    const visible = viewport();
    if (box && visible) sheet.setView(frameSchematic(box, visible, mode));
  }, [symbols, notes, shapes, page?.frame, sheet]);
  useEffect(() => {
    if (remembered.fitted || !symbols.length) return;
    remembered.fitted = true; frame('read');
  }, [frame, remembered, symbols.length]);
  const focus = (ids: string[]) => {
    const chosen = symbols.filter((sym) => ids.includes(sym.part.id));
    const box = sheetExtent(chosen), visible = viewport();
    if (!box || !visible) return;
    // What is in view already stays where the person sees it: a part added where they right-clicked, say.
    const { x, y, k } = sheet.view;
    const tight = { x0: Math.min(...chosen.map((sym) => sym.x + sym.layout.bounds.x0)), y0: Math.min(...chosen.map((sym) => sym.y + sym.layout.bounds.y0)), x1: Math.max(...chosen.map((sym) => sym.x + sym.layout.bounds.x1)), y1: Math.max(...chosen.map((sym) => sym.y + sym.layout.bounds.y1)) };
    const inView = tight.x0 * k + x >= visible.left && tight.x1 * k + x <= visible.width - visible.right && tight.y0 * k + y >= 0 && tight.y1 * k + y <= visible.height;
    if (!inView) sheet.setView(frameSchematic(box, visible, 'focus', k));
  };
  useEffect(() => {
    // Project broadcasts recreate the array; only changed IDs should locate a part — and only a part picked
    // somewhere else (the navigator, another place, an agent): a click on the sheet must not make it jump (brief 129).
    if (!drag.moved && !pickedHere.current) focus(selection);
  }, [selectionKey]);
  // A part shown here from elsewhere is framed and ringed (brief 173): "See it on the schematic", Find, the navigator.
  const [spot, setSpot] = useState<{ id: string; key: number } | null>(null);
  const reveal = useApp((state) => state.schematicReveal);
  useEffect(() => {
    if (!reveal || !symbols.some((sym) => sym.part.id === reveal)) return;
    useApp.setState({ schematicReveal: null });
    focus([reveal]);
    setSpot({ id: reveal, key: Date.now() });
  }, [reveal, symbols]);
  useEffect(() => {
    const locate = (event: Event) => { const id = (event as CustomEvent<string>).detail; focus([id]); setSpot({ id, key: Date.now() }); };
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
  // The next thing that is wrong on the sheet, brought into view and ringed.
  const nextMark = () => {
    if (!marks.length) return;
    const index = (marks.findIndex((mark) => mark.key === markAt) + 1) % marks.length;
    const mark = marks[index], visible = viewport();
    setMarkAt(mark.key);
    if (visible) sheet.setView(frameSchematic({ x0: mark.x - 160, y0: mark.y - 110, x1: mark.x + 160, y1: mark.y + 110 }, visible, 'focus', Math.max(sheet.view.k, 1)));
  };

  const pick = (id: string, additive: boolean) => {
    pickedHere.current = true;
    window.setTimeout(() => { pickedHere.current = false; }, 200);
    select([id], additive);
  };
  // The left button on the empty sheet draws a box that selects; the right button pans, as in Altium (the wheel pressed pans everywhere, brief 122).
  const onBackground = (e: ReactPointerEvent) => {
    if (e.button === 2) { rightPan.current = true; skipMenu.current = false; sheet.beginPan(e, true); return; }
    if (e.button === 0) boxSelect.begin(e);
  };
  const onGrab = (e: ReactPointerEvent, id: string, unit?: number) => {
    e.stopPropagation();
    if (e.button === 2) {
      // The menu that follows acts on what is under the pointer: it is selected unless it already is.
      if (!useApp.getState().selection.includes(id)) pick(id, false);
      rightPan.current = true;
      skipMenu.current = false;
      sheet.beginPan(e, true);
      return;
    }
    if (e.button !== 0) return;
    if (e.shiftKey || e.ctrlKey || e.metaKey) { pick(id, true); return; }
    const current = useApp.getState().selection;
    // A symbol of a selection drags the whole selection that is on this sheet with it.
    const group = current.includes(id) ? symbols.filter((sym) => current.includes(sym.part.id)) : symbols.filter((sym) => sym.part.id === id);
    if (!current.includes(id)) pick(id, false);
    grabbed.current = id;
    if (!editable) return;
    resting.current = nets;
    // One sub-component of a part in several boxes is dragged alone, the others staying where they are (brief 166, S3g).
    const own = symbols.find((sym) => sym.part.id === id);
    if (unit !== undefined && own?.layout.units) {
      drag.begin(e, id, { [id]: { x: own.x, y: own.y } }, { index: unit, offsets: own.layout.units.map((item) => ({ index: item.index, dx: item.dx, dy: item.dy })) });
      return;
    }
    drag.begin(e, id, Object.fromEntries(group.map((sym) => [sym.part.id, { x: sym.x, y: sym.y }])));
  };
  const onMove = (e: ReactPointerEvent) => {
    pointer.current = sheet.toSheet(e.clientX, e.clientY);
    if (from || shaping || busing) setCursor(pointer.current);
    if (!noteDrag.move(e) && !shapeDrag.move(e) && !wireDrag.move(e) && !drag.move(e) && !boxSelect.move(e)) sheet.movePan(e);
  };
  const onUp = (e: ReactPointerEvent) => {
    const moved = noteDrag.end();
    if (moved) {
      // A note let go where it was taken is picked; one dragged is stored where it was let go.
      const was = notes.find((item) => item.id === moved.id);
      if ((moved.dx || moved.dy) && was && target.kind === 'board') void dispatch({ type: 'schematic.note.set', boardId: target.boardId, sheetId: target.sheetId, id: moved.id, x: was.x + moved.dx, y: was.y + moved.dy });
      return;
    }
    const shifted = shapeDrag.end();
    if (shifted) {
      const was = shapes.find((item) => item.id === shifted.id);
      if ((shifted.dx || shifted.dy) && was && target.kind === 'board') void dispatch({ type: 'schematic.shape.set', boardId: target.boardId, sheetId: target.sheetId, id: shifted.id, from: [was.from[0] + shifted.dx, was.from[1] + shifted.dy], to: [was.to[0] + shifted.dx, was.to[1] + shifted.dy] });
      return;
    }
    if (wireDrag.end()) return;
    const still = !drag.offset.dx && !drag.offset.dy, several = drag.ids.length > 1;
    if (drag.end(touches.map((touch) => [touch.pin, touch.to]))) {
      // A click on one symbol of a selection, without moving it, picks that one alone.
      if (still && several && grabbed.current) pick(grabbed.current, false);
      return;
    }
    const box = boxSelect.end();
    if (box && 'box' in box) {
      const taken = symbols.filter((sym) => { const body = sym.layout.bundle ?? sym.layout.body; return boxTakes(box.box, { x0: sym.x + body.x0, y0: sym.y + body.y0, x1: sym.x + body.x1, y1: sym.y + body.y1 }); }).map((sym) => sym.part.id);
      pickedHere.current = true;
      window.setTimeout(() => { pickedHere.current = false; }, 200);
      if (box.additive) select([...new Set([...useApp.getState().selection, ...taken])]);
      else { select(taken); selectNet(null); }
      return;
    }
    const ended = sheet.endPan();
    if (rightPan.current) {
      rightPan.current = false;
      skipMenu.current = ended === 'pan';
      return;
    }
    // A bus being drawn takes a corner where the sheet is clicked, square to the one before (brief 166, S3b).
    if (box && 'click' in box && busing) {
      const at = sheet.toSheet(e.clientX, e.clientY);
      if (at) { const next = squareTo(busing.points.at(-1)!, at); if (next[0] !== busing.points.at(-1)![0] || next[1] !== busing.points.at(-1)![1]) setBusing({ ...busing, points: [...busing.points, next] }); }
      return;
    }
    // A shape being drawn ends where the sheet is clicked next (brief 166, S2).
    if (box && 'click' in box && shaping && target.kind === 'board') {
      const [x, y] = sheet.toSheet(e.clientX, e.clientY), to: Vec2 = [Math.round(x / SCH.grid) * SCH.grid, Math.round(y / SCH.grid) * SCH.grid];
      if (to[0] !== shaping.from[0] || to[1] !== shaping.from[1]) void dispatch<{ id: string }>({ type: 'schematic.shape.set', boardId: target.boardId, sheetId: target.sheetId, kind: shaping.kind, from: shaping.from, to }).then((result) => result && setShape(result.id));
      setShaping(null); setCursor(null);
      return;
    }
    // While a wire is drawn from a pin, a click on the empty sheet fixes a corner of it (brief 166).
    if (box && 'click' in box && from) { const at = sheet.toSheet(e.clientX, e.clientY); if (at) setBends((list) => [...list, [Math.round(at[0] / SCH.grid) * SCH.grid, Math.round(at[1] / SCH.grid) * SCH.grid]]); return; }
    if (box && 'click' in box && !box.additive) { select([]); selectNet(null); setFrom(null); setNote(null); setShape(null); }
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
    const noteId = hit.closest('[data-note-id]')?.getAttribute('data-note-id');
    if (noteId && target.kind === 'board') { open({ kind: 'note', boardId: target.boardId, sheetId: target.sheetId, id: noteId }); return; }
    const part = hit.closest('[data-part-id]')?.getAttribute('data-part-id');
    const net = hit.closest('[data-net-id]')?.getAttribute('data-net-id');
    if (part) showDetails({ part }); else if (net) showDetails({ net });
  };
  const onPin = async (ref: PinRef) => {
    if (!from) { setFrom(ref); setCursor(null); setBends([]); return; }
    const start = from, corners = bends;
    setFrom(null); setCursor(null); setBends([]);
    // A 45° wire is drawn as clicked even with no corner: straight out, the slant, straight in.
    if (pinKey(start) !== pinKey(ref)) await dispatch({ type: 'net.connect', pins: [start, ref], ...(corners.length || slant ? { via: corners } : {}), ...(slant ? { diagonal: true } : {}) });
  };
  // A wire or a net's label clicked while a connection is drawn from a pin joins that pin to the net (brief 136).
  const onNet = (id: string) => {
    if (!from) { selectNet(id); return; }
    const start = from;
    setFrom(null); setCursor(null); setBends([]);
    void dispatch({ type: 'net.connect', pins: [start], net: id });
  };
  const fromEnd = from ? endOf(symbols, from) : null;
  const peeked = peek ? symbols.find((sym) => sym.part.id === peek) : undefined;
  const symbolOf = (id: string) => symbols.find((item) => item.part.id === id);
  // Right-click: the menu of what is under the pointer (brief 123) — unless the right button has just panned the sheet.
  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (skipMenu.current) { skipMenu.current = false; return; }
    setFrom(null); setCursor(null); setBends([]);
    // Once the person points at the page, its view is theirs: a first part added here must not re-frame it.
    remembered.fitted = true;
    pointer.current = sheet.toSheet(e.clientX, e.clientY);
    const here = pointer.current, page = target.kind === 'board' ? target : null;
    const onSheet = () => useApp.getState().selection.filter((id) => !!symbolOf(id));
    const chosenFor = (id: string) => { const ids = onSheet(); return ids.includes(id) ? ids : [id]; };
    const pinNet = (pin: PinRef) => project.nets.find((net) => net.nodes.some((node) => pinKey(node) === pinKey(pin)));
    const supplies = project.nets.flatMap((net) => { const kind = netPowerKind(project, lookup, net); return kind ? [{ id: net.id, name: net.name, ground: kind === 'ground' }] : []; })
      .sort((a, b) => Number(b.ground) - Number(a.ground) || a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, 8);
    const noteOf = (id: string) => notes.find((item) => item.id === id);
    setMenu({ x: e.clientX, y: e.clientY, ...sheetMenu(project, e.target as Element, {
      editable, allPins, customize, manage,
      selected: useApp.getState().selection.filter((id) => !!symbolOf(id)).length,
      details: showDetails,
      showIn3D: (id) => { select([id]); setWorkspace('assembly'); },
      showOnPcb: (id) => { const board = boardOfPart(project, id); if (board) { select([id]); setBoardId(board); setWorkspace('pcb'); } },
      onBoard: (id) => !!boardOfPart(project, id),
      openCode: (id) => { const sym = symbolOf(id); if (sym?.code) openCode({ partId: id, path: sym.code.path, line: 1 }); },
      programmable: (id) => !!symbolOf(id)?.code,
      turn: (id) => edit.turn(90, id),
      turnable: (id) => canTurn(symbolOf(id)?.def),
      mirror: (id) => edit.mirror(id),
      mirrorable: (id) => canMirror(symbolOf(id)?.def),
      copy: (id) => edit.copy(id),
      duplicate: (id) => edit.duplicate(id),
      repeat: (id) => editable && open({ kind: 'repeat', ids: edit.chosen(id) }),
      saveBlock: (id) => open({ kind: 'save-block', ids: edit.chosen(id) }),
      symbolEditable: (id) => { const part = project.parts.find((item) => item.id === id); return !!part && isBoxSymbol(lookup(part.moduleId)); },
      editSymbol: (id) => { const part = project.parts.find((item) => item.id === id); if (part) open({ kind: 'symbol', moduleId: part.moduleId }); },
      editUnits: (id) => { const part = project.parts.find((item) => item.id === id); if (part) open({ kind: 'units', moduleId: part.moduleId }); },
      componentEditable: (id) => { const part = project.parts.find((item) => item.id === id); return !!part && project.customModules.some((def) => def.id === part.moduleId) && isComponent(lookup(part.moduleId)); },
      editComponent: (id) => { const part = project.parts.find((item) => item.id === id); if (part) open({ kind: 'component', moduleId: part.moduleId }); },
      paste: edit.canPaste() ? edit.paste : undefined,
      selectAll: edit.selectAll,
      connectFrom: (pin) => { setFrom(pin); setCursor(null); setBends([]); },
      noConnect: edit.noConnect,
      flagged: (pin) => !!project.parts.find((part) => part.id === pin.partId)?.schematic?.noConnect?.includes(pin.pinId),
      supplies,
      connectTo: (pin, net) => void dispatch({ type: 'net.connect', pins: [pin], net }),
      connectToNet: (pin) => open({ kind: 'net', pin }),
      netOfPin: (pin) => { const net = pinNet(pin); return net && { id: net.id, name: net.name }; },
      disconnect: (pin) => void dispatch({ type: 'net.disconnect', pins: [pin] }),
      remove: (id) => void dispatch({ type: 'part.remove', ids: chosenFor(id) }),
      revalue: (id) => open({ kind: 'value', partId: id }),
      revaluable: (id) => isStandardId(symbolOf(id)?.part.moduleId ?? ''),
      align: (how) => void dispatch({ type: 'schematic.align', ids: onSheet(), how }),
      renameNet: (net) => open({ kind: 'rename-net', netId: net }),
      removeNet: (net) => void dispatch({ type: 'net.remove', net }),
      addHere: (what) => page && open({ kind: 'add', initialKind: what === 'module' || what === 'block' ? what : 'component', boardId: page.boardId, sheetId: page.sheetId, ...(here ? { at: here } : {}), ...(what === 'module' || what === 'block' ? {} : { source: what }) }),
      noteHere: () => page && open({ kind: 'note', boardId: page.boardId, sheetId: page.sheetId, at: here ? [Math.round(here[0] / SCH.grid) * SCH.grid, Math.round(here[1] / SCH.grid) * SCH.grid] : [0, 0] }),
      editNote: (id) => page && open({ kind: 'note', boardId: page.boardId, sheetId: page.sheetId, id }),
      frameNote: (id, on) => page && void dispatch({ type: 'schematic.note.set', boardId: page.boardId, sheetId: page.sheetId, id, frame: on }),
      noteFramed: (id) => !!noteOf(id)?.frame,
      removeNote: (id) => page && void dispatch({ type: 'schematic.note.remove', boardId: page.boardId, sheetId: page.sheetId, ids: [id] }),
      newPage: () => page && open({ kind: 'add', initialKind: 'sheet', boardId: page.boardId }),
      find: () => window.dispatchEvent(new CustomEvent('rs:schematic-find')),
      erc: () => window.dispatchEvent(new CustomEvent('rs:schematic-erc')),
      drawShape: (kind) => { if (here) { setShaping({ kind, from: [Math.round(here[0] / SCH.grid) * SCH.grid, Math.round(here[1] / SCH.grid) * SCH.grid] }); setCursor(here); } },
      shapeOf: (id) => { const found = shapes.find((item) => item.id === id); return found && { kind: found.kind, dashed: !!found.dashed }; },
      setShape: (id, patch) => page && target.kind === 'board' && void dispatch({ type: 'schematic.shape.set', boardId: target.boardId, sheetId: target.sheetId, id, ...patch }),
      removeShape: (id) => page && target.kind === 'board' && void dispatch({ type: 'schematic.shape.remove', boardId: target.boardId, sheetId: target.sheetId, ids: [id] }),
      frame: () => page && target.kind === 'board' && open({ kind: 'frame', boardId: target.boardId, sheetId: target.sheetId }),
      drawBus: () => { if (here) { setBusing({ points: [[Math.round(here[0] / SCH.grid) * SCH.grid, Math.round(here[1] / SCH.grid) * SCH.grid]] }); setCursor(here); } },
      busOf: (id) => buses.find((bus) => bus.id === id),
      editBus: (id) => target.kind === 'board' && open({ kind: 'bus', boardId: target.boardId, sheetId: target.sheetId, id }),
      redrawBus: (id) => { if (here) { setBusing({ id, points: [[Math.round(here[0] / SCH.grid) * SCH.grid, Math.round(here[1] / SCH.grid) * SCH.grid]] }); setCursor(here); } },
      removeBus: (id) => target.kind === 'board' && void dispatch({ type: 'schematic.bus.remove', boardId: target.boardId, sheetId: target.sheetId, ids: [id] }),
      netClassesOf: (netId) => {
        if (target.kind !== 'board') return null;
        const record = boardLayout(project, target.boardId).netClasses;
        const classes = (record?.classes ?? []).map((item) => ({ id: item.id, name: item.name, detail: `Tracks ${item.trackWidth} mm (${item.minWidth}–${item.maxWidth}) · clearance ${item.clearance} mm` }));
        return { classes, current: record?.assignments.find((item) => item.netId === netId)?.classId ?? null };
      },
      directivesOf: (netId) => {
        if (target.kind !== 'board') return null;
        const pair = pairOf(routing, netId), name = (id: string) => project.nets.find((item) => item.id === id)?.name ?? id;
        const self = project.nets.find((item) => item.id === netId);
        const partners = self && !pair ? pairPartners(project.nets, netId, routing, (item) => !!netPowerKind(project, lookup, item)).map((item) => ({ id: item.id, name: item.name, pairName: withPair(undefined, self, item, { width: 1, gap: 1, viaGap: 1 }).pair.name })) : [];
        const found = netDirectives(routing, netId), length = found?.length ? directiveText({ length: found.length })[0] : null;
        return { pair: pair ? { name: pair.name, sign: pair.positiveNetId === netId ? 'p' : 'n', partner: name(pair.positiveNetId === netId ? pair.negativeNetId : pair.positiveNetId) } : null, partners, length };
      },
      pairWith: (netId, partnerId) => {
        if (target.kind !== 'board') return;
        const a = project.nets.find((item) => item.id === netId), b = project.nets.find((item) => item.id === partnerId);
        if (!a || !b) return;
        // As the PCB's own pair editor: the net class's track width where it has one, the board's clearance as the gaps.
        const pcb = boardLayout(project, target.boardId), rules = pcbConfiguration(pcb).rules;
        const classId = pcb.netClasses?.assignments.find((item) => item.netId === netId)?.classId, cls = pcb.netClasses?.classes.find((item) => item.id === classId);
        const next = withPair(routing, a, b, { width: cls?.trackWidth ?? rules.signalWidth, gap: rules.clearance, viaGap: rules.clearance }).routing;
        void dispatch({ type: 'pcb.configure', projectId: project.id, boardId: target.boardId, configuration: { routing: next }, expected: { routing: routing ?? null } });
      },
      unpair: (netId) => target.kind === 'board' && void dispatch({ type: 'pcb.configure', projectId: project.id, boardId: target.boardId, configuration: { routing: withoutPair(routing, netId) }, expected: { routing: routing ?? null } }),
      lengthTarget: (netId) => target.kind === 'board' && open({ kind: 'length', boardId: target.boardId, netId }),
      setNetClass: (netId, classId) => {
        if (target.kind !== 'board') return;
        const record = boardLayout(project, target.boardId).netClasses;
        if (!record) return;
        const next = { classes: record.classes, assignments: [...record.assignments.filter((item) => item.netId !== netId), ...(classId ? [{ netId, classId }] : [])] };
        void dispatch({ type: 'pcb.configure', projectId: project.id, boardId: target.boardId, configuration: { netClasses: next }, expected: { netClasses: record } });
      },
      labels: edit.labels,
      selectNet,
      routeAutomatically: (net) => void dispatch({ type: 'schematic.wires.set', net, wires: null }),
      add: place,
      fit: () => frame('fit'),
      actualSize: () => zoom(1),
      togglePins: () => setAllPins(!allPins),
    }) });
  };
  const box = boxSelect.box;
  return <>
    <svg ref={sheet.ref} className={`sheet schematic-circuit-sheet ${editable ? '' : 'schematic-device-view'}`} aria-label={`${name} schematic`} onWheel={sheet.onWheel} onContextMenu={openMenu} onDoubleClick={onDouble} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { pointer.current = null; }} onPointerCancel={() => { drag.cancel(); wireDrag.cancel(); boxSelect.cancel(); sheet.endPan(); rightPan.current = false; }}>
      <defs><pattern id="schematic-grid-minor" width={SCH.grid} height={SCH.grid} patternUnits="userSpaceOnUse"><path d={`M${SCH.grid},0H0V${SCH.grid}`} fill="none" stroke="var(--sch-grid)" strokeWidth={0.6} /></pattern><pattern id="schematic-grid" width={SCH.grid * 5} height={SCH.grid * 5} patternUnits="userSpaceOnUse"><rect width={SCH.grid * 5} height={SCH.grid * 5} fill="url(#schematic-grid-minor)" /><path d={`M${SCH.grid * 5},0H0V${SCH.grid * 5}`} fill="none" stroke="var(--sch-grid-major)" strokeWidth={0.65} /></pattern></defs>
      <g transform={sheet.transform}>
        <rect x={-20000} y={-20000} width={40000} height={40000} fill="url(#schematic-grid)" onPointerDown={onBackground} />
        {page?.frame && target.kind === 'board' && <SheetFrame frame={page.frame} title={`${project.name} — ${page.name}`} board={projectBoards(project).find((board) => board.id === target.boardId)?.name ?? target.boardId} page={`${boardSheets(project, target.boardId).findIndex((item) => item.id === page.id) + 1} of ${boardSheets(project, target.boardId).length}`} edited={page.editedAt} block={project.titleBlock} />}
        {buses.length > 0 && <SheetBuses buses={buses} nets={nets} strong={strong} />}
        {nets.map((view) => <NetLines key={view.net.id} view={view} strong={strong === view.net.id} faded={!!strong && strong !== view.net.id} onPick={() => onNet(view.net.id)} onHover={(over) => setHovered(over ? view.net.id : null)} />)}
        {directives.size > 0 && <SheetDirectives nets={nets} symbols={symbols} directives={directives} strong={strong} />}
        {symbols.map((sym) => <SymbolBox key={sym.part.id} sym={sym} selected={selection.includes(sym.part.id)} flash={flash.includes(sym.part.id)} wired={wired} from={from} lit={lit} hidden={(sym.def.pins?.length ?? 0) - sym.layout.pins.length} onGrab={(e, unit) => onGrab(e, sym.part.id, unit)} onPin={(ref) => void onPin(ref)} onPeek={(over) => setPeek(over ? sym.part.id : null)} onCode={sym.code ? () => openCode({ partId: sym.part.id, path: sym.code!.path, line: 1 }) : undefined} />)}
        {spot && (() => { const sym = symbols.find((item) => item.part.id === spot.id); return sym ? <SheetSpotlight key={spot.key} box={{ x0: sym.x + sym.layout.bounds.x0, y0: sym.y + sym.layout.bounds.y0, x1: sym.x + sym.layout.bounds.x1, y1: sym.y + sym.layout.bounds.y1 }} done={() => setSpot(null)} /> : null; })()}
        {touches.map((touch) => <circle key={pinKey(touch.pin)} className="pin-touch" cx={touch.x} cy={touch.y} r={9}><title>{`${pinKey(touch.pin)} joins ${touch.label}`}</title></circle>)}
        <SheetNotes notes={notes} selected={note} moving={noteDrag.moving} onGrab={(e, item) => { if (e.button !== 0 || !editable) return; e.stopPropagation(); setNote(item.id); select([]); selectNet(null); noteDrag.begin(e, item.id); }} />
        {busing && <BusPreview points={cursor ? [...busing.points, squareTo(busing.points.at(-1)!, cursor)] : busing.points} />}
        <SheetShapes shapes={shapes} selected={shape} moving={shapeDrag.moving} onGrab={(e, item) => { if (e.button !== 0 || !editable || shaping) return; e.stopPropagation(); setShape(item.id); setNote(null); select([]); selectNet(null); shapeDrag.begin(e, item.id); }} />
        {shaping && cursor && <ShapePreview kind={shaping.kind} from={shaping.from} to={[Math.round(cursor[0] / SCH.grid) * SCH.grid, Math.round(cursor[1] / SCH.grid) * SCH.grid]} />}
        <SheetMarks marks={marks} current={markAt} />
        {peeked && !drag.moved && <AvatarPeek sym={peeked} scale={sheet.view.k} />}
        {editing && <WireEditor view={editing} onGrab={(e, link, segment) => wireDrag.begin(e, editing, link, segment)} onBend={(e, link, bend) => wireDrag.beginBend(e, editing, link, bend)} onBreak={(e, link, segment) => { const [x, y] = sheet.toSheet(e.clientX, e.clientY); wireDrag.beginBreak(e, editing, link, segment, { x, y }); }} />}
        {fromEnd && (cursor || bends.length > 0) && <path className="rubber" d={`M${wirePath(fromEnd, cursor ? bends : bends.slice(0, -1), cursor ? { x: Math.round(cursor[0] / SCH.grid) * SCH.grid, y: Math.round(cursor[1] / SCH.grid) * SCH.grid, side: 'left' } : { x: bends.at(-1)![0], y: bends.at(-1)![1], side: 'left' }, slant).map((p) => `${p.x},${p.y}`).join('L')}`} fill="none" />}
        {bends.map(([x, y], i) => <circle key={i} className="rubber-corner" cx={x} cy={y} r={3.5} />)}
        {box && <rect className={`schematic-select-box ${box.crossing ? 'crossing' : ''}`} x={Math.min(box.x0, box.x1)} y={Math.min(box.y0, box.y1)} width={Math.abs(box.x1 - box.x0)} height={Math.abs(box.y1 - box.y0)} strokeWidth={1.2 / sheet.view.k} />}
      </g>
    </svg>
    {!symbols.length && <div className="schematic-empty"><Rows3 size={30} /><h2>{editable ? 'This sheet is ready for its first component' : `No ${target.kind} in this group yet`}</h2><p>{editable ? 'Add a component to this page, or organise existing parts between sheets.' : 'Add a real device from the library. Its connections use the same robot project.'}</p><button className="btn primary" onClick={place}><Plus size={14} />Add to electronics</button></div>}
    {connections && <NetList views={nets} selected={selectedNet} onPick={selectNet} onHover={setHovered} />}
    <div className="schematic-sheet-title"><strong>{name}</strong><span>{target.kind === 'board' ? `${target.boardId} / ${target.sheetId}` : 'Predefined device connections'} · {symbols.length} components{target.kind === 'modules' ? ' · Read-only pinouts' : ''}</span></div>
    <div className="schematic-sheet-dock"><button className={`btn sm ${allPins ? 'active' : ''}`} title="Show free pins for new connections" onClick={() => setAllPins(!allPins)}><Rows3 size={14} />{allPins ? 'All pins' : 'Connected pins'}</button>{editing?.drawn && <button className="btn sm" title={`Route ${editing.net.name} automatically again, as if nobody had drawn it`} onClick={() => void dispatch({ type: 'schematic.wires.set', net: editing.net.id, wires: null })}><Spline size={14} />Route automatically</button>}{(selection.length > 0 || !!selectedNet) && <button className={`btn sm ${details ? 'active' : ''}`} title="Details of what is selected (D) — also by a double-click, or from its right-click menu" onClick={() => setDetails(!details)}><PanelRight size={14} />Details</button>}<button className="btn sm" title="KiCad's electrical rule check of every page: pins left open, inputs nothing drives, outputs in conflict" onClick={() => window.dispatchEvent(new CustomEvent('rs:schematic-erc'))}><ShieldCheck size={14} />Check</button>{marks.length > 0 && <button className="btn sm schematic-marks-button" title={`What is wrong on this sheet — ${marks.flatMap((mark) => mark.messages).slice(0, 4).join(' · ')}${marks.length > 4 ? ' …' : ''}. Click to go to the next one.`} onClick={nextMark}><TriangleAlert size={14} />{marks.length === 1 ? '1 problem' : `${marks.length} problems`}</button>}<button className="btn sm" disabled={!symbols.length && !notes.length} onClick={() => frame('fit')}><Scan size={14} />Fit view</button><div className="schematic-zoom"><button className="icon-btn" title="Zoom out" onClick={() => zoom(sheet.view.k / 1.25)}><Minus size={13} /></button><button title="Actual size (100%)" onClick={() => zoom(1)}>{Math.round(sheet.view.k * 100)}%</button><button className="icon-btn" title="Zoom in" onClick={() => zoom(sheet.view.k * 1.25)}><Plus size={13} /></button></div></div>
    <div className={`schematic-sheet-hint ${from || shaping || busing || touches.length ? 'connecting' : ''}`}>{touches.length ? `Let go to connect ${touches.map((touch) => `${pinKey(touch.pin)} to ${touch.label}`).join(', ')}` : busing ? `Drawing a bus · click for each corner${busing.points.length > 1 ? ` (${busing.points.length - 1} stretch${busing.points.length > 2 ? 'es' : ''}, Backspace takes one back)` : ''} · Enter ends it · Esc cancels` : shaping ? `Drawing ${shaping.kind === 'rect' ? 'a rectangle' : shaping.kind === 'arrow' ? 'an arrow' : 'a line'} · click where it ${shaping.kind === 'rect' ? 'has its other corner' : 'ends'} · Esc cancels` : from ? `Connect ${pinKey(from)} · click the sheet for a corner${bends.length ? ` (${bends.length}, Backspace takes one back)` : ''} · ${slant ? '45° corners' : 'square corners'}, Shift+Space switches · then a pin or a wire · Esc cancels` : editing ? `${editing.net.name}${editing.drawn ? ' · drawn by hand' : ''} · drag a wire or a bend to move it · Shift+drag breaks a wire · Esc deselects` : editable ? 'Right-click to add here · click two pins to connect · R turns, X mirrors · Ctrl+F finds' : 'Predefined device symbols · click two external pins to connect · scroll to zoom'}</div>
    {menu && <ContextMenu {...menu} close={() => setMenu(null)} />}
  </>;
}
