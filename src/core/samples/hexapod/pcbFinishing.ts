import { pcbConfiguration } from '../../pcbConfiguration';
import { PCB_TEARDROP_DEFAULTS, type PcbTeardrops } from '../../pcbTeardrops';
import type { PcbStitching } from '../../pcbStitching';
import type { Project } from '../../types';

/**
 * H1's carrier is drilled and etched by a board house and its 0.25 mm signals enter 1.7 mm header pads: teardrops
 * keep those joints whole when a drill wanders. KiCad leaves out the pads that lie in a ground pour of their own net.
 */
export const h1Teardrops = (): PcbTeardrops => ({ ...PCB_TEARDROP_DEFAULTS });

/**
 * Ground is poured on both sides; a staggered field of vias ties the two pours into one plane, so a return current
 * under a top-side servo signal has a short way down and the ESP32's radio sees a quiet ground. The vias take the
 * board's via rule (1.2 mm holes, sized for the power vias); 10 mm leaves room for routing between them.
 */
export function h1Stitching(project: Project): PcbStitching {
  const ground = project.nets.find((net) => net.name === 'GND');
  if (!ground) throw new Error('H1 stitching needs its GND net.');
  const { viaDrill, viaDiameter } = pcbConfiguration(project.pcb).rules;
  return { id: 'SGND', name: 'Ground stitching', netId: ground.id, pitch: 10, diameter: viaDiameter, drill: viaDrill, margin: .5, pattern: 'staggered' };
}
