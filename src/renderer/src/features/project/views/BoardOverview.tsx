import { useMemo } from 'react';
import { ratsnest } from '@core/pcb';
import { DEFAULT_PCB_STACKUP } from '@core/pcbConfiguration';
import { useApp, useLookup } from '@/state/store';
import { BoardThumb } from '../BoardThumb';
import { Page, Stats, type OverviewProps } from './blocks';

/** The board file: the board as a picture of its copper, with its size, layers and what is on it. */
export function BoardOverview(_: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const { pcb } = project;
  const open = useMemo(() => ratsnest(project, lookup).length, [project, lookup]);
  return (
    <Page lead="The circuit board as copper: its outline, where each part's pads sit and the tracks and vias that join them. The files a board house needs are written from it in Build." wide>
      <Stats
        items={[
          { value: `${pcb.width} × ${pcb.height}`, label: 'mm' },
          { value: pcb.stackup?.copperLayers ?? DEFAULT_PCB_STACKUP.copperLayers, label: 'copper layers' },
          { value: Object.keys(pcb.placements).length, label: 'parts placed' },
          { value: pcb.traces.length, label: 'tracks' },
          { value: pcb.vias.length, label: 'vias' },
          { value: open, label: 'still to route', tone: open ? 'var(--warn)' : 'var(--ok)' },
        ]}
      />
      <div className="pv-board">
        <BoardThumb />
      </div>
    </Page>
  );
}
