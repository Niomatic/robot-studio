import { Box, Cable, CodeXml, Image, LayoutGrid, Maximize, PanelRight, Plus, RotateCw, Rows3, Scan, Settings2, Spline, Workflow } from 'lucide-react';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';
import type { Project } from '@core/types';
import type { DetailsTab } from '@/state/store';
import type { MenuItem } from '@/ui/ContextMenu';
import type { SchematicManageTarget } from '@/features/wiring/schematicUi';

/** What a schematic sheet can do from its right-click menu; the sheet supplies each. */
export interface SheetActions {
  editable: boolean;
  allPins: boolean;
  /** Opens the Details panel on a unit or a connection (brief 129): a click alone opens nothing. */
  details(target: { part: string } | { net: string }, tab?: DetailsTab): void;
  customize(target: SchematicAppearanceTarget): void;
  manage(target: SchematicManageTarget): void;
  showIn3D(partId: string): void;
  /** Opens a programmed unit's code; `programmable` says which units have it. */
  openCode(partId: string): void;
  programmable(partId: string): boolean;
  /** Turns a two-terminal symbol a quarter turn (brief 138); `turnable` says which symbols turn. */
  turn(partId: string): void;
  turnable(partId: string): boolean;
  selectNet(netId: string): void;
  routeAutomatically(netId: string): void;
  add(): void;
  tidy(): void;
  fit(): void;
  actualSize(): void;
  togglePins(): void;
}

const ICON = 14;

/**
 * The right-click menu of a schematic sheet (brief 123), for what is under the pointer: a unit, a net, or the sheet
 * itself. It is where a thing's details are asked for, and it holds what need not be at hand in the dock —
 * the dock keeps what is used all the time.
 */
export function sheetMenu(project: Project, target: Element, act: SheetActions): { title: string; items: MenuItem[] } {
  const partId = target.closest('[data-part-id]')?.getAttribute('data-part-id');
  const part = partId ? project.parts.find((item) => item.id === partId) : undefined;
  if (part) {
    return { title: `${part.id} · ${part.schematicAppearance?.title ?? part.name}`, items: [
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details({ part: part.id }, 'overview') },
      { label: 'Wiring', icon: <Cable size={ICON} />, run: () => act.details({ part: part.id }, 'wiring') },
      'separator',
      ...(act.programmable(part.id) ? [{ label: 'Open its code', icon: <CodeXml size={ICON} />, run: () => act.openCode(part.id) }, 'separator' as const] : []),
      { label: 'Picture and title…', icon: <Image size={ICON} />, run: () => act.customize({ kind: 'part', id: part.id }) },
      ...(act.editable && act.turnable(part.id) ? [{ label: 'Turn a quarter', hint: 'R', icon: <RotateCw size={ICON} />, run: () => act.turn(part.id) }] : []),
      ...(act.editable ? [{ label: 'Manage…', icon: <Settings2 size={ICON} />, run: () => act.manage({ kind: 'part', partId: part.id }) }] : []),
      'separator',
      { label: 'Show in 3D', icon: <Box size={ICON} />, run: () => act.showIn3D(part.id) },
    ] };
  }
  const netId = target.closest('[data-net-id]')?.getAttribute('data-net-id');
  const net = netId ? project.nets.find((item) => item.id === netId) : undefined;
  if (net) {
    const drawn = !!project.schematicWires?.[net.id];
    return { title: net.name, items: [
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details({ net: net.id }) },
      { label: act.editable ? 'Select and edit its wires' : 'Select', icon: <Workflow size={ICON} />, run: () => act.selectNet(net.id) },
      ...(act.editable ? [{ label: 'Route automatically', hint: drawn ? undefined : 'already', disabled: !drawn, icon: <Spline size={ICON} />, run: () => act.routeAutomatically(net.id) }] : []),
    ] };
  }
  return { title: 'This sheet', items: [
    ...(act.editable ? [{ label: 'Add a component…', icon: <Plus size={ICON} />, run: act.add }, 'separator' as const] : []),
    { label: 'Fit view', icon: <Scan size={ICON} />, run: act.fit },
    { label: 'Actual size', hint: '100%', icon: <Maximize size={ICON} />, run: act.actualSize },
    { label: act.allPins ? 'Show connected pins only' : 'Show all pins', icon: <Rows3 size={ICON} />, run: act.togglePins },
    ...(act.editable ? ['separator' as const, { label: 'Tidy sheet', hint: 'moves every symbol', icon: <LayoutGrid size={ICON} />, run: act.tidy }] : []),
  ] };
}
