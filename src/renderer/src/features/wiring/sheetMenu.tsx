import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, Box, Cable, ClipboardPaste, CodeXml, Copy, CopyPlus, Cpu, FilePlus2, FlipHorizontal2, Frame, Image, Layers, Maximize, Minus, MoveRight, PanelRight, PenLine, PencilRuler, LayoutGrid, Square, Pencil, Plus, RefreshCw, RotateCw, Rows3, Rows4, Ruler, Scan, Search, Settings2, ShieldCheck, Spline, SquareDashedMousePointer, StickyNote, Tags, Trash2, Unplug, Waypoints, Workflow, X, Zap, Equal } from 'lucide-react';
import type { ReactNode } from 'react';
import { PCB_ALIGN_NAMES, type PcbAlign } from '@core/pcbAlign';
import type { ShapeKind } from '@core/schematicShapes';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';
import type { PinRef, Project } from '@core/types';
import type { DetailsTab } from '@/state/store';
import { submenu, type MenuItem } from '@/ui/ContextMenu';
import { SchematicIcon } from '@/features/wiring/SchematicIcons';
import type { SchematicManageTarget } from '@/features/wiring/schematicUi';

/** What can be added where the sheet was right-clicked (brief 166). */
export type AddHere = 'resistor' | 'capacitor' | 'inductor' | 'catalogue' | 'kicad' | 'new' | 'module' | 'block';

/** What a schematic sheet can do from its right-click menu; the sheet supplies each. */
export interface SheetActions {
  editable: boolean;
  allPins: boolean;
  /** How many symbols of this sheet are selected: an action asked of one of them acts on all. */
  selected: number;
  /** Opens the Details panel on a unit or a connection (brief 129): a click alone opens nothing. */
  details(target: { part: string } | { net: string }, tab?: DetailsTab): void;
  customize(target: SchematicAppearanceTarget): void;
  manage(target: SchematicManageTarget): void;
  showIn3D(partId: string): void;
  /** Cross-probes to the PCB: the part selected on its board there; `onBoard` says which parts are on one. */
  showOnPcb(partId: string): void;
  onBoard(partId: string): boolean;
  /** Opens a programmed unit's code; `programmable` says which units have it. */
  openCode(partId: string): void;
  programmable(partId: string): boolean;
  /** Turns a two-terminal symbol a quarter turn (brief 138); `turnable` says which symbols turn. */
  turn(partId: string): void;
  turnable(partId: string): boolean;
  /** Flips a symbol left for right; `mirrorable` says which can be. */
  mirror(partId: string): void;
  mirrorable(partId: string): boolean;
  copy(partId: string): void;
  duplicate(partId: string): void;
  /** Repeats the symbols as channels (brief 166, S3): asks how many. */
  repeat(partId: string): void;
  /** A box symbol's pins on their sides (brief 166, S3c): whether the part's symbol is a box, and its editor. */
  symbolEditable(partId: string): boolean;
  editSymbol(partId: string): void;
  /** A box drawn as sub-components (brief 166, S3g): its pins in several boxes kept in one bundle. */
  editUnits(partId: string): void;
  /** A component of the project's own, changed whole (brief 166, S3e): its pins, kinds, sides and footprint. */
  componentEditable(partId: string): boolean;
  editComponent(partId: string): void;
  /** Keeps the symbols as a design block (brief 166, S3f): the selection when the part is in it. */
  saveBlock(partId: string): void;
  /** Takes the part out of the robot — the selection when it is in it. */
  remove(partId: string): void;
  /** Changes a standard part's value or package in place; `revaluable` says which parts are standard. */
  revalue(partId: string): void;
  revaluable(partId: string): boolean;
  /** Aligns or distributes the selected symbols. */
  align(how: PcbAlign): void;
  /** Pastes what was copied here; absent when nothing was. */
  paste?: () => void;
  selectAll(): void;
  /** Starts a connection from a pin, as a click on it does: clicks on the empty sheet then set its corners. */
  connectFrom(pin: PinRef): void;
  /** The supply nets a free pin can join from its menu, ground first. */
  supplies: { id: string; name: string; ground: boolean }[];
  connectTo(pin: PinRef, netId: string): void;
  /** Opens the list of nets to join a pin to one by its name. */
  connectToNet(pin: PinRef): void;
  netOfPin(pin: PinRef): { id: string; name: string } | undefined;
  disconnect(pin: PinRef): void;
  /** Flags a pin as left unconnected on purpose, or takes the flag away; `flagged` says which a pin is. */
  noConnect(pin: PinRef, on: boolean): void;
  flagged(pin: PinRef): boolean;
  /** Draws a net with a label at each pin (true), or as wires again. */
  labels(netId: string, labels: boolean): void;
  selectNet(netId: string): void;
  routeAutomatically(netId: string): void;
  renameNet(netId: string): void;
  removeNet(netId: string): void;
  /** The net classes of the page's board, the one a net is in (brief 166, S2); null on a page of no board. */
  netClassesOf(netId: string): { classes: { id: string; name: string; detail: string }[]; current: string | null } | null;
  setNetClass(netId: string, classId: string | null): void;
  /** A net's directives on the page's board (brief 166, S3): its pair, the nets it can be paired with, its length; null on a page of no board. */
  directivesOf(netId: string): { pair: { name: string; sign: 'p' | 'n'; partner: string } | null; partners: { id: string; name: string; pairName: string }[]; length: string | null } | null;
  pairWith(netId: string, partnerId: string): void;
  unpair(netId: string): void;
  lengthTarget(netId: string): void;
  /** Adds where the sheet was right-clicked: a part of a family, a catalogue part, a module, a note. */
  addHere(what: AddHere): void;
  noteHere(): void;
  /** A note's own items. */
  editNote(id: string): void;
  frameNote(id: string, on: boolean): void;
  noteFramed(id: string): boolean;
  removeNote(id: string): void;
  /** Adds a device (a view without pages: actuators, batteries, modules). */
  add(): void;
  newPage(): void;
  find(): void;
  /** Opens KiCad's electrical rule check. */
  erc(): void;
  /** Starts drawing a line, an arrow or a rectangle from the point right-clicked (brief 166, S2). */
  drawShape(kind: ShapeKind): void;
  /** A shape's own items: what it is, dashed or not, turned into another kind, removed. */
  shapeOf(id: string): { kind: ShapeKind; dashed: boolean } | undefined;
  setShape(id: string, patch: { kind?: ShapeKind; dashed?: boolean }): void;
  removeShape(id: string): void;
  /** Opens the page's frame and title block. */
  frame(): void;
  /** Buses (brief 166, S3b): one drawn from the point right-clicked; a bus's members and name, its line drawn again, removed. */
  drawBus(): void;
  busOf(id: string): { name: string; nets: string[] } | undefined;
  editBus(id: string): void;
  redrawBus(id: string): void;
  removeBus(id: string): void;
  fit(): void;
  actualSize(): void;
  togglePins(): void;
}

const ICON = 14;
const ALIGN_ICONS: Record<PcbAlign, ReactNode> = {
  left: <AlignStartVertical size={ICON} />, right: <AlignEndVertical size={ICON} />, top: <AlignStartHorizontal size={ICON} />, bottom: <AlignEndHorizontal size={ICON} />,
  centerX: <AlignCenterVertical size={ICON} />, centerY: <AlignCenterHorizontal size={ICON} />, distributeX: <AlignHorizontalSpaceAround size={ICON} />, distributeY: <AlignVerticalSpaceAround size={ICON} />,
};

/** The items a pin adds to the top of its part's menu: wiring it, joining it to a supply or a net by name, leaving it open. */
function pinItems(pin: PinRef, act: SheetActions): MenuItem[] {
  const net = act.netOfPin(pin), flagged = act.flagged(pin);
  const items: MenuItem[] = [{ label: `Connect from ${pin.partId}.${pin.pinId}`, detail: 'Click the empty sheet to set corners, then a pin or a wire', icon: <Waypoints size={ICON} />, run: () => act.connectFrom(pin) }];
  if (!act.editable) return [...items, 'separator'];
  if (net) items.push({ label: `Disconnect from ${net.name}`, icon: <Unplug size={ICON} />, run: () => act.disconnect(pin) });
  else {
    items.push(submenu('Connect to', <Zap size={ICON} />, [
      ...act.supplies.map((supply): MenuItem => ({ label: supply.name, detail: supply.ground ? 'Ground: a ground symbol at the pin' : 'Supply: a power symbol at the pin', icon: <Zap size={ICON} />, run: () => act.connectTo(pin, supply.id) })),
      ...(act.supplies.length ? ['separator' as const] : []),
      { label: 'A net by its name…', detail: 'As a net label joins it', icon: <Tags size={ICON} />, run: () => act.connectToNet(pin) },
    ]));
    items.push({ label: flagged ? 'Remove the no-connect flag' : 'Mark as not connected', hint: flagged ? undefined : 'NC', icon: <X size={ICON} />, run: () => act.noConnect(pin, !flagged) });
  }
  return [...items, 'separator'];
}

/** The net classes a net can be put in, as one submenu: its board's classes, the one it is in marked; or why there are none. */
function netClassItems(netId: string, act: SheetActions): MenuItem[] {
  const classes = act.netClassesOf(netId);
  if (!classes) return [];
  const items: MenuItem[] = classes.classes.length
    ? [...classes.classes.map((item): MenuItem => ({ label: item.name, detail: item.detail, on: classes.current === item.id, run: () => act.setNetClass(netId, item.id) })), 'separator', { label: 'The board\'s own rules', detail: 'In no net class', on: classes.current === null, run: () => act.setNetClass(netId, null) }]
    : [{ label: 'This board has no net classes yet', detail: 'Make them in the PCB place, Board setup → Net classes', disabled: true, run: () => {} }];
  const current = classes.classes.find((item) => item.id === classes.current);
  return [submenu('Net class', <Layers size={ICON} />, items, current ? current.name : classes.classes.length ? 'The board\'s own rules' : 'This board has none yet: PCB → Board setup')];
}

/** A net's directives (brief 166, S3): its differential pair as a submenu — its other half, or the nets it can be paired with — and its length target. */
function directiveItems(netId: string, act: SheetActions): MenuItem[] {
  const now = act.directivesOf(netId);
  if (!now) return [];
  const items: MenuItem[] = now.pair
    ? [{ label: `Pair ${now.pair.name}`, detail: `Its ${now.pair.sign === 'p' ? 'positive' : 'negative'} half, with ${now.pair.partner}`, disabled: true, run: () => {} }, 'separator', { label: 'Take it out of the pair', detail: 'Both halves are single nets again; the pair\'s length and skew go', icon: <Unplug size={ICON} />, run: () => act.unpair(netId) }]
    : now.partners.length ? now.partners.slice(0, 10).map((item): MenuItem => ({ label: `With ${item.name}`, detail: `Pair ${item.pairName}`, run: () => act.pairWith(netId, item.id) }))
      : [{ label: 'No other net on this board to pair with', disabled: true, run: () => {} }];
  return [
    submenu('Differential pair', <Equal size={ICON} />, items, now.pair ? `${now.pair.name} ${now.pair.sign === 'p' ? '+' : '−'}` : 'Routed side by side with another net'),
    { label: 'Length target…', detail: now.length ?? 'How long it is routed on the board', icon: <Ruler size={ICON} />, run: () => act.lengthTarget(netId) },
  ];
}

/** The Align submenu of a selection of symbols. */
function alignItems(act: SheetActions): MenuItem[] {
  const one = (how: PcbAlign, min = 2): MenuItem => ({ label: PCB_ALIGN_NAMES[how], icon: ALIGN_ICONS[how], disabled: act.selected < min, run: () => act.align(how) });
  return [one('left'), one('right'), one('top'), one('bottom'), 'separator', one('centerX'), one('centerY'), 'separator', one('distributeX', 3), one('distributeY', 3)];
}

/** What can be added at the point right-clicked on a page. */
function addItems(act: SheetActions): MenuItem[] {
  const family = (what: AddHere, label: string, kind: 'component' | 'module'): MenuItem => ({ label, icon: <SchematicIcon kind={kind} size={ICON} />, run: () => act.addHere(what) });
  return [
    family('resistor', 'Add a resistor here…', 'component'),
    family('capacitor', 'Add a capacitor here…', 'component'),
    family('inductor', 'Add an inductor here…', 'component'),
    family('catalogue', 'Add a component from the catalogue…', 'component'),
    family('kicad', 'Add a part from KiCad’s libraries…', 'component'),
    { label: 'Define a new component here…', detail: 'Its pins by number, a footprint of KiCad’s', icon: <PencilRuler size={ICON} />, run: () => act.addHere('new') },
    family('module', 'Add a module here…', 'module'),
    { label: 'Place a design block here…', detail: 'A piece of circuit saved before', icon: <SchematicIcon kind="block" size={ICON} />, run: () => act.addHere('block') },
    { label: 'Write a note here…', icon: <StickyNote size={ICON} />, run: act.noteHere },
    submenu('Draw from here', <PenLine size={ICON} />, [
      { label: 'A line', detail: 'Click where it ends', icon: <Minus size={ICON} />, run: () => act.drawShape('line') },
      { label: 'An arrow', detail: 'Click where it points', icon: <MoveRight size={ICON} />, run: () => act.drawShape('arrow') },
      { label: 'A rectangle', detail: 'Click its other corner', icon: <Square size={ICON} />, run: () => act.drawShape('rect') },
      'separator',
      { label: 'A bus', detail: 'Click its corners, Enter, then choose its nets', icon: <Rows4 size={ICON} />, run: act.drawBus },
    ]),
  ];
}

/**
 * The right-click menu of a schematic sheet (brief 123), for what is under the pointer: a pin, a unit, a net, a note or
 * the sheet itself. It is where a thing's details are asked for, and where the things that need not be at hand in the
 * dock are — adding at the point above all (brief 166).
 */
export function sheetMenu(project: Project, target: Element, act: SheetActions): { title: string; items: MenuItem[] } {
  // A bus (brief 166, S3b): its members and name, its line drawn again, taken away.
  const busId = target.closest('[data-bus-id]')?.getAttribute('data-bus-id');
  const bus = busId && act.editable ? act.busOf(busId) : undefined;
  if (busId && bus) return { title: `Bus ${bus.name} · ${bus.nets.length} nets`, items: [
    { label: 'Members and name…', icon: <Rows4 size={ICON} />, run: () => act.editBus(busId) },
    { label: 'Draw its line again', detail: 'From here: click its corners, Enter', icon: <PenLine size={ICON} />, run: () => act.redrawBus(busId) },
    'separator',
    { label: 'Delete the bus', detail: 'Its nets are drawn as wires again; nothing is disconnected', icon: <Trash2 size={ICON} />, run: () => act.removeBus(busId) },
  ] };
  const shapeId = target.closest('[data-shape-id]')?.getAttribute('data-shape-id');
  const shape = shapeId && act.editable ? act.shapeOf(shapeId) : undefined;
  if (shapeId && shape) {
    const other: ShapeKind = shape.kind === 'arrow' ? 'line' : 'arrow';
    return { title: `${shape.kind === 'rect' ? 'Rectangle' : shape.kind === 'arrow' ? 'Arrow' : 'Line'} ${shapeId}`, items: [
      { label: shape.dashed ? 'Draw it solid' : 'Draw it dashed', icon: <Spline size={ICON} />, run: () => act.setShape(shapeId, { dashed: !shape.dashed }) },
      ...(shape.kind !== 'rect' ? [{ label: other === 'arrow' ? 'Turn it into an arrow' : 'Take its arrowhead away', icon: <MoveRight size={ICON} />, run: () => act.setShape(shapeId, { kind: other }) }] : []),
      'separator',
      { label: 'Delete', hint: 'Del', icon: <Trash2 size={ICON} />, run: () => act.removeShape(shapeId) },
    ] };
  }
  const noteId = target.closest('[data-note-id]')?.getAttribute('data-note-id');
  if (noteId && act.editable) {
    const framed = act.noteFramed(noteId);
    return { title: `Note ${noteId}`, items: [
      { label: 'Edit…', hint: 'Double-click', icon: <Pencil size={ICON} />, run: () => act.editNote(noteId) },
      { label: framed ? 'Take the frame away' : 'Draw a frame round it', icon: <Frame size={ICON} />, run: () => act.frameNote(noteId, !framed) },
      'separator',
      { label: 'Delete', hint: 'Del', icon: <Trash2 size={ICON} />, run: () => act.removeNote(noteId) },
    ] };
  }
  const partId = target.closest('[data-part-id]')?.getAttribute('data-part-id');
  const part = partId ? project.parts.find((item) => item.id === partId) : undefined;
  const pinId = target.closest('[data-pin-id]')?.getAttribute('data-pin-id');
  if (part) {
    const many = act.selected > 1 ? ` ${act.selected} symbols` : '';
    return { title: pinId ? `${part.id}.${pinId}` : `${part.id} · ${part.schematicAppearance?.title ?? part.name}`, items: [
      ...(pinId ? pinItems({ partId: part.id, pinId }, act) : []),
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details({ part: part.id }, 'overview') },
      { label: 'Wiring', icon: <Cable size={ICON} />, run: () => act.details({ part: part.id }, 'wiring') },
      'separator',
      ...(act.programmable(part.id) ? [{ label: 'Open its code', icon: <CodeXml size={ICON} />, run: () => act.openCode(part.id) }, 'separator' as const] : []),
      ...(act.editable ? [
        ...(act.revaluable(part.id) ? [{ label: 'Change value…', detail: 'Another value, rating or package, in place', icon: <RefreshCw size={ICON} />, run: () => act.revalue(part.id) }] : []),
        ...(act.turnable(part.id) ? [{ label: `Turn a quarter${many}`, hint: 'R', icon: <RotateCw size={ICON} />, run: () => act.turn(part.id) }] : []),
        ...(act.mirrorable(part.id) ? [{ label: `Mirror${many}`, hint: 'X', icon: <FlipHorizontal2 size={ICON} />, run: () => act.mirror(part.id) }] : []),
        ...(act.selected > 1 ? [submenu(`Align${many}`, <AlignStartVertical size={ICON} />, alignItems(act))] : []),
        { label: `Copy${many}`, hint: 'Ctrl+C', icon: <Copy size={ICON} />, run: () => act.copy(part.id) },
        { label: `Duplicate${many}`, hint: 'Ctrl+D', icon: <CopyPlus size={ICON} />, run: () => act.duplicate(part.id) },
        { label: `Repeat as channels…`, detail: 'Copies with their own nets, the supplies shared', icon: <Rows3 size={ICON} />, run: () => act.repeat(part.id) },
        { label: `Save as design block…${many}`, detail: 'To place again, here or in another project', icon: <SchematicIcon kind="block" size={ICON} />, run: () => act.saveBlock(part.id) },
        ...(act.componentEditable(part.id) ? [{ label: 'Edit component…', detail: 'Its pins, their kinds and sides, its footprint', icon: <PencilRuler size={ICON} />, run: () => act.editComponent(part.id) }]
          : act.symbolEditable(part.id) ? [{ label: 'Edit symbol…', detail: 'Its pins on the four sides of its box', icon: <PenLine size={ICON} />, run: () => act.editSymbol(part.id) }] : []),
        ...(act.symbolEditable(part.id) ? [{ label: 'Sub-components…', detail: 'Its pins in several boxes, one part in a bundle', icon: <LayoutGrid size={ICON} />, run: () => act.editUnits(part.id) }] : []),
        'separator' as const,
      ] : []),
      { label: 'Picture and title…', icon: <Image size={ICON} />, run: () => act.customize({ kind: 'part', id: part.id }) },
      ...(act.editable ? [{ label: 'Manage…', icon: <Settings2 size={ICON} />, run: () => act.manage({ kind: 'part', partId: part.id }) }] : []),
      'separator',
      ...(act.onBoard(part.id) ? [{ label: 'Show on the PCB', icon: <Cpu size={ICON} />, run: () => act.showOnPcb(part.id) }] : []),
      { label: 'Show in 3D', icon: <Box size={ICON} />, run: () => act.showIn3D(part.id) },
      ...(act.editable ? ['separator' as const, { label: `Delete${many}`, hint: 'Del', detail: 'From the robot: the sheet, the PCB and 3D', icon: <Trash2 size={ICON} />, run: () => act.remove(part.id) }] : []),
    ] };
  }
  const netId = target.closest('[data-net-id]')?.getAttribute('data-net-id');
  const net = netId ? project.nets.find((item) => item.id === netId) : undefined;
  if (net) {
    const drawn = !!project.schematicWires?.[net.id];
    const labelled = !!project.schematicLabels?.includes(net.id);
    return { title: net.name, items: [
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details({ net: net.id }) },
      { label: act.editable ? 'Select and edit its wires' : 'Select', icon: <Workflow size={ICON} />, run: () => act.selectNet(net.id) },
      ...(act.editable ? [
        { label: 'Route automatically', hint: drawn ? undefined : 'already', disabled: !drawn, icon: <Spline size={ICON} />, run: () => act.routeAutomatically(net.id) },
        { label: labelled ? 'Draw as wires' : 'Draw as labels', detail: labelled ? 'Wires between its pins again' : 'Its name at each pin, no wire across the page', icon: <Tags size={ICON} />, run: () => act.labels(net.id, !labelled) },
        'separator' as const,
        ...netClassItems(net.id, act),
        ...directiveItems(net.id, act),
        { label: 'Rename…', icon: <Pencil size={ICON} />, run: () => act.renameNet(net.id) },
        { label: 'Delete connection', hint: 'Del', detail: `Its ${net.nodes.length} pins are left unconnected`, icon: <Trash2 size={ICON} />, run: () => act.removeNet(net.id) },
      ] : []),
    ] };
  }
  return { title: 'This sheet', items: [
    ...(act.editable ? [...addItems(act), 'separator' as const] : [{ label: 'Add a device…', icon: <Plus size={ICON} />, run: act.add }, 'separator' as const]),
    ...(act.paste ? [{ label: 'Paste here', hint: 'Ctrl+V', icon: <ClipboardPaste size={ICON} />, run: act.paste }, 'separator' as const] : []),
    ...(act.editable ? [{ label: 'New page of this board…', icon: <FilePlus2 size={ICON} />, run: act.newPage }, { label: 'Frame and title block…', icon: <Frame size={ICON} />, run: act.frame }] : []),
    { label: 'Find…', hint: 'Ctrl+F', icon: <Search size={ICON} />, run: act.find },
    { label: 'Electrical rule check', detail: 'KiCad checks every page', icon: <ShieldCheck size={ICON} />, run: act.erc },
    { label: 'Select all', hint: 'Ctrl+A', icon: <SquareDashedMousePointer size={ICON} />, run: act.selectAll },
    'separator',
    { label: 'Fit view', icon: <Scan size={ICON} />, run: act.fit },
    { label: 'Actual size', hint: '100%', icon: <Maximize size={ICON} />, run: act.actualSize },
    { label: act.allPins ? 'Show connected pins only' : 'Show all pins', icon: <Rows3 size={ICON} />, run: act.togglePins },
  ] };
}
