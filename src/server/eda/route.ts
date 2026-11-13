import type { CircuitElement, RouteRequest, RouteResult, RoutedTrace, RoutedVia } from '@core/boardCircuit';
import type { PcbSide, Vec2 } from '@core/types';
import type { EdaModules, Element } from './sidecar';

/** tscircuit accepts only letters, digits and underscores in a net name. */
const safeName = (name: string, index: number): string => `N${index}_${name.replace(/\W/g, '_')}`;

/**
 * Routes a board with tscircuit's autorouter, in this process and offline. The board is
 * handed over as tscircuit elements — one chip per part, its pads as plated holes, a
 * trace from every pad to its net — and what comes back (circuit-json `pcb_trace`s) is
 * turned into our polylines and vias.
 *
 * Their convention is mm from the board centre with +Y up; ours is mm from the top-left
 * corner with +Y down. Parts are given unrotated at the board centre with absolute pad
 * positions, so no rotation or mirroring convention has to agree.
 */
export async function route(eda: EdaModules, request: RouteRequest): Promise<RouteResult> {
  const { createElement: h, RootCircuit } = eda;
  const { width, height, rules } = request;
  const theirs = (x: number, y: number) => ({ pcbX: +(x - width / 2).toFixed(4), pcbY: +(height / 2 - y).toFixed(4) });
  const ours = (p: { x: number; y: number }): Vec2 => [+(p.x + width / 2).toFixed(3), +(height / 2 - p.y).toFixed(3)];

  const pinOf = new Map<string, string>();
  const children: Element[] = [];
  for (const part of request.parts) {
    const holes = part.pads.map((pad, i) => {
      pinOf.set(`${part.id}.${pad.pin}`, `pin${i + 1}`);
      return h('platedhole', { shape: 'circle', portHints: [`pin${i + 1}`], ...theirs(pad.x, pad.y), holeDiameter: rules.padDrill, outerDiameter: rules.padDiameter });
    });
    children.push(h('chip', { name: part.id, footprint: h('footprint', null, holes), pcbX: 0, pcbY: 0, pcbRotation: 0 }));
  }
  const netName = new Map<string, string>();
  request.nets.forEach((net, n) => {
    const name = safeName(net.name, n);
    netName.set(name, net.name);
    children.push(h('net', { name, nominalTraceWidth: net.width }));
    for (const node of net.nodes) {
      const [part] = node.split('.');
      children.push(h('trace', { from: `.${part} > .${pinOf.get(node)}`, to: `net.${name}`, thickness: net.width }));
    }
  });

  const circuit = new RootCircuit();
  let failure: string | undefined;
  circuit.on('autorouting:error', (e) => (failure = e?.error?.message ?? 'the autorouter stopped'));
  circuit.add(
    h(
      'board',
      {
        width,
        height,
        layers: 2,
        // The local solver; 'auto_cloud' would send the board to a server and is never used.
        autorouter: 'auto_local',
        // The router falls back to this width, so it is the signal width, not a smaller "minimum".
        minTraceWidth: rules.signalWidth,
        minViaHoleDiameter: rules.viaDrill,
        minViaPadDiameter: rules.viaDiameter,
        minTraceToPadEdgeClearance: rules.clearance,
        minPadEdgeToPadEdgeClearance: rules.clearance,
        minBoardEdgeClearance: rules.edgeClearance,
      },
      children,
    ),
  );
  const started = performance.now();
  await circuit.renderUntilSettled();
  if (failure) throw new Error(`The board could not be routed: ${failure}`);
  return { ...copper(circuit.getCircuitJson(), netName, ours), ms: Math.round(performance.now() - started) };
}

type RoutePoint = { route_type: 'wire' | 'via'; x: number; y: number; width?: number; layer?: PcbSide; via_diameter?: number; via_hole_diameter?: number };

/** Their traces as ours: one polyline per stretch of one layer and width, vias on their own. */
function copper(circuit: CircuitElement[], netName: Map<string, string>, ours: (p: { x: number; y: number }) => Vec2): Pick<RouteResult, 'traces' | 'vias'> {
  const nameOfNet = new Map(circuit.filter((e) => e.type === 'source_net').map((n) => [n.source_net_id as string, netName.get(n.name as string) ?? (n.name as string)]));
  const netOfTrace = new Map(circuit.filter((e) => e.type === 'source_trace').map((t) => [t.source_trace_id as string, nameOfNet.get((t.connected_source_net_ids as string[] | undefined)?.[0] ?? '')]));
  const traces: RoutedTrace[] = [];
  const vias: RoutedVia[] = [];
  for (const trace of circuit.filter((e) => e.type === 'pcb_trace')) {
    const net = netOfTrace.get(trace.source_trace_id as string) ?? nameOfNet.get(trace.connection_name as string);
    if (!net) continue;
    let run: RoutedTrace | null = null;
    const flush = () => {
      if (run && run.points.length > 1) traces.push(run);
      run = null;
    };
    for (const p of trace.route as RoutePoint[]) {
      if (p.route_type === 'via') {
        flush();
        vias.push({ net, at: ours(p), drill: +(p.via_hole_diameter ?? 0).toFixed(3), diameter: +(p.via_diameter ?? 0).toFixed(3) });
        continue;
      }
      const width = +(p.width ?? 0).toFixed(3);
      // A segment takes the width of its start point, so a change of width or layer starts a new polyline here.
      if (run && p.layer === run.layer) run.points.push(ours(p));
      if (!run || p.layer !== run.layer || width !== run.width) {
        flush();
        run = { net, layer: p.layer === 'bottom' ? 'bottom' : 'top', width, points: [ours(p)] };
      }
    }
    flush();
  }
  // The same via is listed by every trace that passes through it.
  const seen = new Set<string>();
  return { traces, vias: vias.filter((v) => !seen.has(`${v.net}|${v.at}`) && seen.add(`${v.net}|${v.at}`)) };
}
