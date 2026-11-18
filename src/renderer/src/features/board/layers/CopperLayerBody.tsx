import { Layers2, PaintBucket, ShieldBan, SquareStack } from 'lucide-react';
import { pcbPads } from '@core/pcb';
import { pcbConfiguration, type PcbCopperLayer } from '@core/pcbConfiguration';
import { formatPcbLength, pcbUnits } from '@core/pcbUnits';
import type { PcbViewSettings } from '@core/pcbView';
import type { ModuleLookup, Project } from '@core/types';

interface Props {
  project: Project; lookup: ModuleLookup; layer: PcbCopperLayer; view: PcbViewSettings; changeView(patch: Partial<PcbViewSettings>): void;
  pickRegion(kind: 'zone' | 'keepout', id: string): void; startPour(): void; stackup(): void;
}

const USE = { signal: 'Signal: tracks', plane: 'Plane: a pour of one net', mixed: 'Mixed: tracks and pours' } as const;

/**
 * One copper layer's own panel (brief 162): what it is in the stack — its place, weight and use — and what lies on it:
 * tracks, pads, vias, the regions poured on it and the keepouts over it. New routes start on it. Its weight and use are
 * the stack's, changed in Board setup.
 */
export function CopperLayerBody({ project, lookup, layer, view, changeView, pickRegion, startPour, stackup }: Props) {
  const pcb = project.pcb, units = pcbUnits(pcb), stack = pcbConfiguration(pcb).stackup.stack;
  const index = stack.copper.findIndex((item) => item.layer === layer), spec = stack.copper[index];
  const tracks = pcb.traces.filter((trace) => trace.layer === layer);
  const length = tracks.reduce((sum, trace) => sum + trace.points.slice(1).reduce((run, end, i) => run + Math.hypot(end[0] - trace.points[i][0], end[1] - trace.points[i][1]), 0), 0);
  const pads = pcbPads(project, lookup), lands = pads.filter((pad) => pad.drill === 0 && (layer === 'top' || layer === 'bottom') && pad.side === layer).length, plated = pads.filter((pad) => pad.drill > 0).length;
  const stitched = pcb.vias.filter((via) => via.stitch !== undefined).length;
  const pours = (pcb.zones ?? []).filter((zone) => zone.layer === layer), keepouts = (pcb.keepouts ?? []).filter((keepout) => keepout.layers.includes(layer));
  const net = (id: string) => project.nets.find((item) => item.id === id)?.name ?? id;
  const oz = spec ? +(spec.thickness / .035).toFixed(1) : 0;
  return <div className="pcb-context-scroll pcb-layer-body">
    <div className="pcb-layer-facts">
      <div><span>Place</span><b>{`L${index + 1} of ${stack.copper.length}`}</b><small>{layer === 'top' ? 'outer, top' : layer === 'bottom' ? 'outer, bottom' : 'inside the board'}</small></div>
      <div><span>Weight</span><b>{oz} oz</b><small>{spec ? formatPcbLength(spec.thickness, units) : '—'}</small></div>
      <div><span>Use</span><b>{spec?.use ?? 'signal'}</b><small>{USE[spec?.use ?? 'signal'].split(': ')[1]}</small></div>
    </div>
    <p className="pcb-layer-note">{view.activeLayer === layer ? 'New routes start on this layer.' : 'Routes start on ' + view.activeLayer + '.'}</p>
    <div className="pcb-layer-section"><b>On this layer</b>
      <ul className="pcb-layer-counts">
        <li><span>Tracks</span><em>{tracks.length}</em><small>{formatPcbLength(length, units)} in all</small></li>
        <li><span>Pads</span><em>{lands + plated}</em><small>{lands} surface lands · {plated} plated through</small></li>
        <li><span>Vias</span><em>{pcb.vias.length}</em><small>through every layer{stitched ? ` · ${stitched} stitching` : ''}</small></li>
      </ul>
    </div>
    <div className="pcb-layer-section"><b>Regions</b>
      {pours.map((zone) => <button key={zone.id} className="pcb-zone-row" onClick={() => pickRegion('zone', zone.id)}><PaintBucket size={14} /><span><b>{zone.name}</b><small>{net(zone.netId)} · priority {zone.priority}</small></span></button>)}
      {keepouts.map((keepout) => <button key={keepout.id} className="pcb-zone-row" onClick={() => pickRegion('keepout', keepout.id)}><ShieldBan size={14} /><span><b>{keepout.name}</b><small>Keepout · {keepout.layers.length} layer{keepout.layers.length > 1 ? 's' : ''}</small></span></button>)}
      {!pours.length && !keepouts.length && <p className="pcb-zone-empty">No copper is poured on this layer, and no keepout covers it.</p>}
    </div>
    <div className="pcb-layer-actions">
      <button className={'btn sm ' + (view.singleLayer ? 'on' : '')} aria-pressed={view.singleLayer} title="Show this copper layer alone (Shift+S)" onClick={() => changeView({ singleLayer: !view.singleLayer })}><Layers2 size={13} />Only this layer</button>
      <button className="btn sm" title="Draw a copper pour on this layer" onClick={startPour}><PaintBucket size={13} />Pour on it</button>
      <button className="btn sm" title="Weight, use, colour and the dielectrics: Board setup → Layer stack" onClick={stackup}><SquareStack size={13} />Layer stack…</button>
    </div>
  </div>;
}
