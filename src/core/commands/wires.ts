import { checkedRoute, type RoutedPart } from '../routes';
import type { ModuleLookup, Project, RoutePoint } from '../types';
import { checkedLength, isWireKind, wireFacts } from '../wires';

/** Commands on wires: where one runs, what it is and how long. (A new one is `part.add` with a `route`.) */
export type WireCommand =
  /** Lay a wire along a new route: the places it runs through, in order, each on a solid part. */
  | { type: 'wire.route'; id: string; route: RoutePoint[] }
  /** Change what a wire is: its kind (a module of the Wires group — another size, say) and its length (null: what its route needs again). */
  | { type: 'wire.set'; id: string; kind?: string; length?: number | null };

type Result = Record<string, unknown>;

export function applyWireCommand(p: Project, cmd: WireCommand, lookup: ModuleLookup): Result {
  const wire = p.parts.find((x) => x.id === cmd.id);
  if (!wire) throw new Error(`Part "${cmd.id}" does not exist.`);
  if (!wire.route) throw new Error(`${wire.id} is not a wire: it was not added with a route. Add a wire with part.add and a route.`);
  if (cmd.type === 'wire.route') {
    const def = lookup(wire.moduleId);
    if (!def) throw new Error(`${wire.id} uses module "${wire.moduleId}", which is not in the catalog.`);
    wire.route = checkedRoute(p, lookup, def, cmd.route, wire.id);
  } else {
    if (cmd.kind === undefined && cmd.length === undefined) throw new Error('Give the kind of the wire, its length, or both.');
    if (cmd.kind !== undefined) {
      const kind = lookup(cmd.kind);
      if (!kind) throw new Error(`Module "${cmd.kind}" is not in the catalog.`);
      if (!isWireKind(kind)) throw new Error(`${kind.name} is not a kind of wire. Pick one from the "wire" category of the catalog.`);
      // The name follows the kind as long as nobody gave the wire a name of its own.
      const was = lookup(wire.moduleId);
      if (!was || wire.name === was.name) wire.name = kind.name;
      wire.moduleId = kind.id;
    }
    if (cmd.length === null) delete wire.length;
    else if (cmd.length !== undefined) wire.length = checkedLength(cmd.length);
  }
  return { id: wire.id, ...wireFacts(p, lookup, wire as RoutedPart) };
}
