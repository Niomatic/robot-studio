import { z } from 'zod';
import { PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
import type { Vec2 } from '@core/types';
import { NM_PER_MM, type PnsActiveRoute, type PnsSnapshot, type ValidatedPnsCandidate } from './contract';
import type { NativeRouteMeasurements } from '@core/pcbNativeRouting';
import { isPaired, isTuning, pnsModes } from './modes';

const id = z.string().min(1).max(1024);
const nm = z.number().int().refine(Number.isSafeInteger, 'Expected safe integer nanometres.');
const point = z.tuple([nm, nm]);
const trace = z.object({ id, sourceId: id.optional(), netId: id, layer: z.enum(PCB_COPPER_LAYERS), widthNm: nm.min(100_000).max(10_000_000), pointsNm: z.tuple([point, point]) }).strict();
const via = z.object({ id, sourceId: id.optional(), netId: id, atNm: point, drillNm: nm.min(200_000).max(4_999_999), diameterNm: nm.max(5_000_000) }).strict();
const head = z.object({ layer: z.enum(PCB_COPPER_LAYERS), netId: id, widthNm: nm.min(100_000).max(10_000_000), pointsNm: z.array(point).max(10000) }).strict();
const metrics = z.object({ mode: z.enum(pnsModes), positiveNetId: id.optional(), negativeNetId: id.optional(), lengthNm: nm.min(0).optional(), positiveLengthNm: nm.min(0).optional(), negativeLengthNm: nm.min(0).optional(), skewNm: nm.optional(), targetNm: nm.optional(), toleranceNm: nm.min(0).optional(), tuningStatus: z.enum(['too-short', 'too-long', 'tuned']).optional() }).strict();
const connection = z.object({ netId: id, fromPadId: id, toPadId: id }).strict();
const candidate = z.object({ status: z.enum(['routing', 'idle', 'blocked']), activeLayer: z.enum(PCB_COPPER_LAYERS).optional(), traces: z.array(trace).max(100000), vias: z.array(via).max(10000), heads: z.array(head).max(256).optional(), metrics: metrics.optional(), connections: z.array(connection).max(2).optional() }).strict();
const mmPoint = (at: [number, number]): Vec2 => [at[0] / NM_PER_MM, at[1] / NM_PER_MM];

/** Only interchange validation: clearance and connectivity stay with the actual PCB engines. */
export function validateCandidate(value: unknown, snapshot: PnsSnapshot, routeNetId: string, active?: PnsActiveRoute): ValidatedPnsCandidate {
  const parsed = candidate.parse(value);
  const nets = new Map(snapshot.nets.map((net) => [net.id, net]));
  if (!nets.has(routeNetId)) throw new Error('The PNS routing net is not on this board.');
  const allowed = new Set(active?.netIds ?? [routeNetId]);
  if ([...allowed].some((id) => !nets.has(id))) throw new Error('The active native route contains a net outside this board.');
  const sources = new Map(snapshot.traces.map((trace) => [trace.sourceId ?? trace.id, trace]));
  const viaSources = new Map(snapshot.vias.map((via) => [via.sourceId ?? via.id, via]));
  const ids = new Set<string>(), seenVias = new Set<string>();
  const unique = (id: string) => { if (ids.has(id)) throw new Error(`PNS returned duplicate copper ID ${id}.`); ids.add(id); };
  const within = (point: [number, number]) => {
    if (point[0] < 0 || point[1] < 0 || point[0] > snapshot.sizeNm[0] || point[1] > snapshot.sizeNm[1]) throw new Error('PNS returned copper outside the board outline.');
  };
  const enabled = (layer: typeof snapshot.layers[number]) => { if (!snapshot.layers.includes(layer)) throw new Error(`PNS returned disabled copper layer ${layer}.`); };
  if (parsed.activeLayer !== undefined) enabled(parsed.activeLayer);
  const knownNet = (netId: string) => {
    const net = nets.get(netId);
    if (!net) throw new Error(`PNS returned unknown net ${netId}.`);
    return net;
  };
  const traces = parsed.traces.map((trace) => {
    unique(trace.id); enabled(trace.layer); trace.pointsNm.forEach(within);
    const net = knownNet(trace.netId), original = trace.sourceId === undefined ? undefined : sources.get(trace.sourceId);
    if (trace.sourceId !== undefined && !original) throw new Error(`PNS returned unknown trace source ${trace.sourceId}.`);
    if (original) {
      if (trace.netId !== original.netId || trace.widthNm !== original.widthNm || trace.layer !== original.layer) throw new Error('PNS changed an existing trace net, width or layer.');
    } else {
      if (!allowed.has(trace.netId) || trace.widthNm < net.minWidthNm || trace.widthNm > (net.maxWidthNm ?? 10000000)) throw new Error('New PNS copper must use an active routing net within its minimum width and maximum width.');
      if (active && isTuning(active.mode)) throw new Error('Native tuning replacements must retain their source trace lineage.');
      if (active?.mode === 'differential' && trace.widthNm !== active.widthNm) throw new Error('Native differential copper must retain the saved pair width.');
    }
    const [start, end] = trace.pointsNm;
    if (start[0] === end[0] && start[1] === end[1]) throw new Error('PNS returned a zero-length trace.');
    return { id: trace.id, ...(trace.sourceId !== undefined ? { sourceId: trace.sourceId } : {}), netId: trace.netId, net: net.name, layer: trace.layer, width: trace.widthNm / NM_PER_MM, points: trace.pointsNm.map(mmPoint) };
  });
  const vias = parsed.vias.map((via) => {
    unique(via.id); within(via.atNm);
    const net = knownNet(via.netId), original = via.sourceId === undefined ? undefined : viaSources.get(via.sourceId);
    if (via.sourceId !== undefined && !original) throw new Error(`PNS returned unknown via source ${via.sourceId}.`);
    if (via.diameterNm <= via.drillNm) throw new Error('PNS returned a via without annular copper.');
    if (original) {
      if (seenVias.has(via.sourceId!)) throw new Error('PNS duplicated an existing via.');
      seenVias.add(via.sourceId!);
      if (via.netId !== original.netId || via.drillNm !== original.drillNm || via.diameterNm !== original.diameterNm) throw new Error('PNS changed an existing via net or dimensions.');
    } else {
      if (via.diameterNm < via.drillNm + 200_000) throw new Error('PNS returned a via with insufficient annular copper.');
      if (!allowed.has(via.netId) || via.drillNm < (net.viaDrillNm ?? snapshot.rules.viaDrillNm) || via.diameterNm < (net.viaDiameterNm ?? snapshot.rules.viaDiameterNm)) throw new Error('New PNS vias must use an active routing net and configured dimensions.');
      if (active && isTuning(active.mode)) throw new Error('Native tuning cannot add new vias.');
    }
    return { id: via.id, ...(via.sourceId !== undefined ? { sourceId: via.sourceId } : {}), netId: via.netId, net: net.name, at: mmPoint(via.atNm), drill: via.drillNm / NM_PER_MM, diameter: via.diameterNm / NM_PER_MM };
  });
  const heads = parsed.heads?.map((head) => {
    enabled(head.layer); head.pointsNm.forEach(within);
    const net = knownNet(head.netId);
    if (!allowed.has(head.netId) || head.widthNm < net.minWidthNm || head.widthNm > (net.maxWidthNm ?? 10000000)) throw new Error('PNS preview heads must use an active routing net within its minimum width and maximum width.');
    return { layer: head.layer, netId: head.netId, width: head.widthNm / NM_PER_MM, points: head.pointsNm.map(mmPoint) };
  });
  const connections = parsed.connections?.map((intent) => {
    if (active?.mode !== 'differential' || !allowed.has(intent.netId)) throw new Error('Native pad intent is outside the active differential pair.');
    if ([intent.fromPadId, intent.toPadId].some((id) => !snapshot.pads.some((pad) => pad.id === id && pad.netId === intent.netId))) throw new Error('Native pad intent changed the physical pad or its net.');
    return intent;
  });
  if (connections && new Set(connections.map((intent) => intent.netId)).size !== connections.length) throw new Error('Native pad intent duplicated a differential-pair member.');
  return { status: parsed.status, ...(parsed.activeLayer !== undefined ? { activeLayer: parsed.activeLayer } : {}), traces, vias, ...(heads ? { heads } : {}), ...(parsed.metrics ? { measurements: validateMetrics(parsed.metrics, snapshot, active) } : {}), ...(connections ? { connections } : {}) };
}

export function validateMetrics(value: unknown, snapshot: PnsSnapshot, active?: PnsActiveRoute): NativeRouteMeasurements {
  const parsed = metrics.parse(value), netIds = new Set(snapshot.nets.map((net) => net.id));
  if (active && parsed.mode !== active.mode) throw new Error('The native measurement mode changed during this session.');
  if (isPaired(parsed.mode)) {
    if (!parsed.positiveNetId || !parsed.negativeNetId || parsed.positiveNetId === parsed.negativeNetId || !netIds.has(parsed.positiveNetId) || !netIds.has(parsed.negativeNetId)) throw new Error('Native measurements contain an invalid explicit differential pair.');
    if (active?.pair && (parsed.positiveNetId !== active.pair.positiveNetId || parsed.negativeNetId !== active.pair.negativeNetId)) throw new Error('Native measurements changed differential pair polarity.');
  }
  if (isTuning(parsed.mode) && (parsed.tuningStatus === undefined || parsed.targetNm === undefined || parsed.toleranceNm === undefined || (parsed.mode === 'tune-skew' ? parsed.skewNm === undefined : parsed.lengthNm === undefined))) throw new Error('Native tuning did not return an actual path measurement and target status.');
  if (isPaired(parsed.mode) && isTuning(parsed.mode) && (parsed.positiveLengthNm === undefined || parsed.negativeLengthNm === undefined || parsed.skewNm !== parsed.positiveLengthNm - parsed.negativeLengthNm)) throw new Error('Native pair measurements must contain both physical path lengths and their P-minus-N skew.');
  if (parsed.mode === 'tune-pair' && parsed.lengthNm !== Math.max(parsed.positiveLengthNm!, parsed.negativeLengthNm!)) throw new Error('Native pair length must equal the longer physical member path.');
  if (active?.tuning && (parsed.targetNm !== active.tuning.targetNm || parsed.toleranceNm !== active.tuning.toleranceNm)) throw new Error('Native tuning changed the configured target or tolerance.');
  const result: NativeRouteMeasurements = { mode: parsed.mode };
  if (parsed.positiveNetId !== undefined) result.positiveNetId = parsed.positiveNetId;
  if (parsed.negativeNetId !== undefined) result.negativeNetId = parsed.negativeNetId;
  for (const [source, target] of [['lengthNm', 'length'], ['positiveLengthNm', 'positiveLength'], ['negativeLengthNm', 'negativeLength'], ['skewNm', 'skew'], ['targetNm', 'target'], ['toleranceNm', 'tolerance']] as const) if (parsed[source] !== undefined) result[target] = parsed[source]! / NM_PER_MM;
  if (parsed.tuningStatus !== undefined) result.tuningStatus = parsed.tuningStatus;
  return result;
}
