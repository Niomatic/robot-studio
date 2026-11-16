import type { RouteRequest, RouteResult } from '@core/boardCircuit';
import { createProject } from '@core/project';
import { parseReport } from '../../kicad/report';

export function validateNativeDrc(text: string): void {
  const report = parseReport(text, 'drc', createProject('Private routing validation'));
  if (report.version !== '10.0.8') throw new Error('The native router returned an unverified KiCad report version.');
  if (report.findings.length) throw new Error(`Native routing left ${report.findings.length} DRC finding(s): ${report.findings.slice(0, 4).map((finding) => `${finding.code}: ${finding.message}`).join('; ')}. No copper was stored.`);
}

/** Native files remain untrusted interchange: reject unknown identities or unsupported geometry. */
export function validateRoute(value: unknown, request: RouteRequest, ms: number): RouteResult {
  const result = value as RouteResult;
  if (!result || !Array.isArray(result.traces) || !Array.isArray(result.vias) || result.traces.length > 100000 || result.vias.length > 10000) throw new Error('Native router returned an invalid or oversized result.');
  const nets = new Map(request.nets.map((net) => [net.name, net])), layers = request.layers ?? ['top', 'bottom'];
  const point = (at: unknown): boolean => Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) && at[0] >= 0 && at[1] >= 0 && at[0] <= request.width && at[1] <= request.height;
  for (const trace of result.traces) {
    const target = nets.get(trace.net);
    if (target === undefined || !layers.includes(trace.layer) || !Number.isFinite(trace.width) || trace.width + .000001 < (target.minWidth ?? target.width) || trace.width > (target.maxWidth ?? 10) + .000001 || !Array.isArray(trace.points) || trace.points.length !== 2 || !trace.points.every(point)) throw new Error('Native route has an unknown net/layer, out-of-range trace width or invalid coordinates. No copper was stored.');
  }
  for (const via of result.vias) {
    const target = nets.get(via.net);
    if (!target || !point(via.at) || !Number.isFinite(via.drill) || !Number.isFinite(via.diameter) || via.drill + .000001 < (target.viaDrill ?? request.rules.viaDrill) || via.diameter + .000001 < (target.viaDiameter ?? request.rules.viaDiameter) || via.diameter <= via.drill || via.diameter > 5) throw new Error('Native route has an invalid via or unknown net. No copper was stored.');
  }
  return { traces: result.traces.map((trace) => ({ net: trace.net, layer: trace.layer, width: trace.width, points: trace.points.map((point) => [...point]) })), vias: result.vias.map((via) => ({ net: via.net, at: [...via.at], drill: via.drill, diameter: via.diameter })), ms };
}
