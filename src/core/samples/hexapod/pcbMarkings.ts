import type { Command } from '../../commands';
import { pcbPads } from '../../pcb';
import type { PcbGraphic } from '../../pcbGraphics';
import type { ModuleLookup, Project } from '../../types';
import { h1TestPointLabels } from './pcbTestPoints';

/**
 * What H1's carrier carries on its silkscreen and where its mask is open (brief 155). Each is there for its builder:
 * the board's name and revision, which way round the battery goes, and a bare ground pad for a probe's ground clip
 * beside the battery input — measuring the servo rail without hunting for a ground. Placed clear of every pad, so
 * KiCad's DRC finds no silkscreen on an opening and no opening across two nets.
 */
export function h1PcbMarkings(project: Project, lookup: ModuleLookup): PcbGraphic[] {
  const pad = (partId: string, pinId: string) => {
    const found = pcbPads(project, lookup).find((item) => item.partId === partId && item.pinId === pinId);
    if (!found) throw new Error(`H1's markings need ${partId}.${pinId} on the carrier.`);
    return found;
  };
  const battery = pad('J1', 'VBAT'), ground = pad('J1', 'GND');
  const below = battery.y + 6.8;
  return [
    { id: 'TITLE', layer: 'top-silk', kind: 'text', at: [125, 84], text: 'HEXAPOD H1 · CONTROLLER CARRIER', height: 1.5, rotation: 0, width: .22 },
    { id: 'REVISION', layer: 'top-silk', kind: 'text', at: [125, 87.6], text: 'REV A · ROBOT STUDIO', height: 1, rotation: 0, width: .15 },
    { id: 'BATT', layer: 'top-silk', kind: 'text', at: [battery.x - 4.96, battery.y], text: 'BATT 2S', height: 1.2, rotation: 90, width: .18 },
    { id: 'BATT_PLUS', layer: 'top-silk', kind: 'text', at: [battery.x, below], text: '+', height: 1.6, rotation: 0, width: .25 },
    { id: 'BATT_MINUS', layer: 'top-silk', kind: 'text', at: [ground.x, below], text: '-', height: 1.6, rotation: 0, width: .25 },
    // 4 × 6 mm of the bottom ground pour, nothing else under it: the clip's teeth bite bare copper.
    { id: 'GND_PROBE', layer: 'bottom-mask', kind: 'rect', from: [4, 38], to: [8, 44], filled: true, width: 0 },
    { id: 'GND_PROBE_LABEL', layer: 'bottom-silk', kind: 'text', at: [6, 46.2], text: 'GND', height: 1.2, rotation: 0, width: .18 },
    // What each test pad probes (brief 160).
    ...h1TestPointLabels(),
  ];
}

export function buildH1PcbMarkings(run: (command: Command) => unknown, project: Project, lookup: ModuleLookup): void {
  for (const graphic of h1PcbMarkings(project, lookup)) run({ type: 'pcb.graphic.set', graphic });
}
