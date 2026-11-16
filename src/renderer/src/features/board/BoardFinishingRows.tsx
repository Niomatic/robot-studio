import { Droplet, Grip } from 'lucide-react';
import { pcbUnits, formatPcbLength } from '@core/pcbUnits';
import { stitchingVias } from '@core/pcbStitching';
import type { PcbZoneFill } from '@core/pcbZones';
import type { Project } from '@core/types';
import type { BoardFinishingController, FinishSelection } from './useBoardFinishing';

interface Props { project: Project; fill: PcbZoneFill | null; selected: FinishSelection | null; finishing: BoardFinishingController; select(value: FinishSelection): void }

/** Teardrops and each via stitching, as rows under the regions: one switch, the rest on request. */
export function BoardFinishingRows({ project, fill, selected, finishing, select }: Props) {
  const teardrops = project.pcb.teardrops, units = pcbUnits(project.pcb);
  const drops = fill?.teardrops?.reduce((sum, entry) => sum + entry.polygons.length, 0);
  const net = (id: string) => project.nets.find((item) => item.id === id)?.name ?? id;
  return <div className="pcb-finish-rows" aria-label="Copper finishing">
    <div className={'pcb-zone-row pcb-finish-row ' + (selected?.kind === 'teardrops' ? 'active' : '')}>
      <button className="pcb-finish-pick" onClick={() => select({ kind: 'teardrops' })}><Droplet size={14} /><span><b>Teardrops</b><small>{teardrops ? `${[teardrops.vias && 'Vias', teardrops.pads && 'pads'].filter(Boolean).join(' and ')}${drops !== undefined ? ` · ${drops} made by KiCad` : ' · needs refill'}` : 'Off'}</small></span></button>
      <button role="switch" aria-checked={!!teardrops} aria-label="Teardrops" className={'pcb-switch ' + (teardrops ? 'on' : '')} disabled={!!finishing.busy} title={teardrops ? 'Turn teardrops off' : 'Turn teardrops on; KiCad makes them at the next fill'} onClick={() => void finishing.teardrops(teardrops ? null : {})}><span /></button>
    </div>
    {(project.pcb.stitching ?? []).map((item) => <button key={item.id} className={'pcb-zone-row ' + (selected?.kind === 'stitching' && selected.id === item.id ? 'active' : '')} onClick={() => select({ kind: 'stitching', id: item.id })}>
      <Grip size={14} /><span><b>{item.name}</b><small>{net(item.netId)} · {stitchingVias(project.pcb, item.id).length} vias · {formatPcbLength(item.pitch, units)} {item.pattern}</small></span>
    </button>)}
  </div>;
}
