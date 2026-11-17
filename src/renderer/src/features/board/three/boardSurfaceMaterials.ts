import { Color } from 'three';
import type { Board3DScene } from './board3d';

const solderMask = { green: '#185b3e', blue: '#193f78', red: '#792b31', black: '#20262a', purple: '#56336e', white: '#e4e6e8', yellow: '#c9a21d' };

/** Display finishes only: the project does not claim a specified HASL or ENIG process. */
/** A side without mask (a single-sided board's bare side) shows the laminate, and its copper bare. */
export function boardSurfaceMaterials(mask: Board3DScene['maskColor'] | null, xray: boolean) {
  const color = mask ? solderMask[mask] : '#a18e57';
  return {
    mask: { color, roughness: mask ? .39 : .83, metalness: mask ? .06 : 0, transparent: xray, opacity: xray ? .12 : 1, depthWrite: !xray },
    edge: { color: '#a18e57', roughness: .83, metalness: 0, transparent: xray, opacity: xray ? .13 : 1, depthWrite: !xray },
    pad: { color: xray ? '#ce9b58' : '#c8c5ad', metalness: .76, roughness: .27 },
    track: mask ? { color: xray ? '#ce9b58' : new Color(color).multiplyScalar(1.17), metalness: xray ? .76 : .1, roughness: xray ? .27 : .3 } : { color: xray ? '#ce9b58' : '#c8c5ad', metalness: .76, roughness: .27 },
  };
}
