import { Box, Cable, ClipboardPaste, CodeXml, Copy, CopyPlus, FlipHorizontal2, Image, Maximize, PanelRight, Plus, RotateCw, Rows3, Scan, Settings2, Spline, SquareDashedMousePointer, Tags, Workflow, X, Cpu, Waypoints } from 'lucide-react';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';
import type { PinRef, Project } from '@core/types';
import type { DetailsTab } from '@/state/store';
import type { MenuItem } from '@/ui/ContextMenu';
import type { SchematicManageTarget } from '@/features/wiring/schematicUi';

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
  /** Pastes what was copied here; absent when nothing was. */
  paste?: () => void;
  selectAll(): void;
  /** Starts a connection from a pin, as a click on it does. */
  connectFrom(pin: PinRef): void;
  /** Flags a pin as left unconnected on purpose, or takes the flag away; `flagged` and `wiredPin` say which a pin is. */
  noConnect(pin: PinRef, on: boolean): void;
  flagged(pin: PinRef): boolean;
  wiredPin(pin: PinRef): boolean;
  /** Draws a net with a label at each pin (true), or as wires again. */
  labels(netId: string, labels: boolean): void;
  selectNet(netId: string): void;
  routeAutomatically(netId: string): void;
  add(): void;
  fit(): void;
  actualSize(): void;
  togglePins(): void;
}

const ICON = 14;

/** The items a pin adds to the top of its part's menu. */
function pinItems(pin: PinRef, act: SheetActions): MenuItem[] {
  const wired = act.wiredPin(pin), flagged = act.flagged(pin);
  return [
    { label: `Connect from ${pin.partId}.${pin.pinId}`, icon: <Waypoints size={ICON} />, run: () => act.connectFrom(pin) },
    ...(act.editable && !wired ? [{ label: flagged ? 'Remove the no-connect flag' : 'Mark as not connected', hint: flagged ? undefined : 'NC', icon: <X size={ICON} />, run: () => act.noConnect(pin, !flagged) }] : []),
    'separator' as const,
  ];
}

/**
 * The right-click menu of a schematic sheet (brief 123), for what is under the pointer: a pin, a unit, a net, or the sheet
 * itself. It is where a thing's details are asked for, and it holds what need not be at hand in the dock —
 * the dock keeps what is used all the time.
 */
export function sheetMenu(project: Project, target: Element, act: SheetActions): { title: string; items: MenuItem[] } {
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
        ...(act.turnable(part.id) ? [{ label: `Turn a quarter${many}`, hint: 'R', icon: <RotateCw size={ICON} />, run: () => act.turn(part.id) }] : []),
        ...(act.mirrorable(part.id) ? [{ label: `Mirror${many}`, hint: 'X', icon: <FlipHorizontal2 size={ICON} />, run: () => act.mirror(part.id) }] : []),
        { label: `Copy${many}`, hint: 'Ctrl+C', icon: <Copy size={ICON} />, run: () => act.copy(part.id) },
        { label: `Duplicate${many}`, hint: 'Ctrl+D', icon: <CopyPlus size={ICON} />, run: () => act.duplicate(part.id) },
        'separator' as const,
      ] : []),
      { label: 'Picture and title…', icon: <Image size={ICON} />, run: () => act.customize({ kind: 'part', id: part.id }) },
      ...(act.editable ? [{ label: 'Manage…', icon: <Settings2 size={ICON} />, run: () => act.manage({ kind: 'part', partId: part.id }) }] : []),
      'separator',
      ...(act.onBoard(part.id) ? [{ label: 'Show on the PCB', icon: <Cpu size={ICON} />, run: () => act.showOnPcb(part.id) }] : []),
      { label: 'Show in 3D', icon: <Box size={ICON} />, run: () => act.showIn3D(part.id) },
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
      ] : []),
    ] };
  }
  return { title: 'This sheet', items: [
    ...(act.editable ? [
      { label: 'Add a component…', icon: <Plus size={ICON} />, run: act.add },
      ...(act.paste ? [{ label: 'Paste here', hint: 'Ctrl+V', icon: <ClipboardPaste size={ICON} />, run: act.paste }] : []),
      'separator' as const,
    ] : []),
    { label: 'Select all', hint: 'Ctrl+A', icon: <SquareDashedMousePointer size={ICON} />, run: act.selectAll },
    { label: 'Fit view', icon: <Scan size={ICON} />, run: act.fit },
    { label: 'Actual size', hint: '100%', icon: <Maximize size={ICON} />, run: act.actualSize },
    { label: act.allPins ? 'Show connected pins only' : 'Show all pins', icon: <Rows3 size={ICON} />, run: act.togglePins },
  ] };
}
