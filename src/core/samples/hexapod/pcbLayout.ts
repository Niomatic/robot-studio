import { PCB_MODULES } from '../../catalog/pcbModules';
import { resolvedFootprint } from '../../pcbFootprint';
import type { Vec2 } from '../../types';
import { BOARD_POSTS, M3, ON_BOARD } from './dims';

/** The same nominal drills as the electrical carrier, expressed in robot XY millimetres. */
export function h1CarrierDrills(): { at: Vec2; diameter: number }[] {
  return [
    ...BOARD_POSTS.map((at) => ({ at: [...at] as Vec2, diameter: M3.close })),
    ...Object.values(ON_BOARD).flatMap((site) => {
      const footprint = resolvedFootprint(PCB_MODULES.find((def) => def.id === site.module)!);
      const angle = site.turn * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
      return [...footprint.pads.map((pad) => ({ at: pad.at, diameter: pad.drill })), ...footprint.holes].map((hole) => ({
        at: [site.at[0] + hole.at[0] * c - hole.at[1] * s, site.at[1] + hole.at[0] * s + hole.at[1] * c] as Vec2,
        diameter: hole.diameter,
      }));
    }),
  ];
}
