import { COLOR, box, cyl, sphere } from '../catalog/helpers';
import type { Primitive } from '../types';
import type { Body } from './electrical';

/**
 * The body of a standard component as simple shapes, from the dimensions of its package:
 * what the 3D views show. Millimetres; the origin is the middle of the two pads on the
 * board's surface, pad 1 towards −X, the board below z = 0. A dimensioned envelope, not a
 * maker's model: leads and terminations are simplified.
 */

export interface BodyLook {
  color: string;
  /** Polarised: its mark is drawn on the side the family puts it on. */
  polarized: boolean;
  /** Colour bands of an axial resistor, from pad 1 on. */
  bands?: string[];
}

const LEAD_BELOW = 3;
const leads = (pitch: number, lead: number, top: number): Primitive[] => [-pitch / 2, pitch / 2].map((x) => cyl(lead / 2, top + LEAD_BELOW, [x, 0, (top - LEAD_BELOW) / 2], COLOR.chrome, 'metal'));

export function bodyGeometry(body: Body, look: BodyLook): Primitive[] {
  switch (body.shape) {
    case 'chip': {
      const [l, w, h] = body.size, t = body.terminal;
      return [
        box([l - 2 * t, w, h], [0, 0, h / 2], look.color, 'plastic'),
        ...[-1, 1].map((side) => box([t, w + 0.02, h + 0.02], [side * (l - t) / 2, 0, h / 2], COLOR.chrome, 'metal')),
      ];
    }
    case 'molded': {
      const [l, w, h] = body.size, t = body.terminal;
      return [
        box([l, w, h], [0, 0, h / 2], look.color, 'plastic'),
        ...[-1, 1].map((side) => box([0.12, w * 0.7, h * 0.55], [side * (l / 2 + 0.06), 0, h * 0.275], COLOR.chrome, 'metal')),
        ...[-1, 1].map((side) => box([t, w * 0.7, 0.1], [side * (l - t) / 2, 0, 0.05], COLOR.chrome, 'metal')),
        // The bar across the top marks the positive end: pad 1.
        ...(look.polarized ? [box([l * 0.14, w, 0.02], [-l * 0.33, 0, h + 0.01], '#6b3d12', 'plastic')] : []),
      ];
    }
    case 'block': {
      const [l, w, h] = body.size;
      return [box([l, w, h], [0, 0, h / 2], look.color, 'plastic'), cyl(Math.min(l, w) * 0.36, 0.04, [0, 0, h + 0.02], '#4a4d54', 'plastic')];
    }
    case 'can': {
      const { diameter: d, height: h, base } = body, plate = Math.min(1, h * 0.18);
      return [
        box([base, base, plate], [0, 0, plate / 2], COLOR.black, 'plastic'),
        cyl(d / 2, h - plate, [0, 0, plate + (h - plate) / 2], look.color, 'metal'),
        ...[-1, 1].map((side) => box([0.9, 0.7, 0.2], [side * (base / 2 + 0.25), 0, 0.1], COLOR.chrome, 'metal')),
        // The black mark on the can's top is its negative side: pad 2.
        ...(look.polarized ? [box([d * 0.3, d * 0.78, 0.02], [d * 0.3, 0, h + 0.01], COLOR.black, 'plastic')] : []),
      ];
    }
    case 'radial': {
      const { diameter: d, height: h, pitch, lead } = body;
      return [
        cyl(d / 2, h, [0, 0, h / 2], look.color, 'plastic'),
        cyl(d / 2 - 0.3, 0.05, [0, 0, h + 0.025], COLOR.chrome, 'metal'),
        // The stripe on the sleeve runs down the negative side: pad 2.
        ...(look.polarized ? [box([0.12, d * 0.45, h * 0.86], [d / 2, 0, h / 2], COLOR.white, 'plastic')] : []),
        ...leads(pitch, lead, 0.2),
      ];
    }
    case 'drum': {
      const { diameter: d, height: h, pitch, lead } = body;
      return [cyl(d / 2, h, [0, 0, h / 2], look.color, 'plastic'), cyl(d / 2 - 0.6, 0.05, [0, 0, h + 0.025], COLOR.copper, 'metal'), ...leads(pitch, lead, 0.2)];
    }
    case 'bead': {
      const { diameter: d, height: h, pitch, lead } = body, r = d / 2, stand = Math.max(0.5, h - d);
      return [
        sphere(r, [0, 0, stand + r], look.color, 'plastic'),
        cyl(r * 0.8, stand, [0, 0, stand / 2 + 0.3], look.color, 'plastic', { radiusTop: r * 0.95 }),
        // The + mark and the stripe are on the positive lead: pad 1.
        ...(look.polarized ? [box([0.12, d * 0.3, d * 0.6], [-r, 0, stand + r], COLOR.black, 'plastic')] : []),
        ...leads(pitch, lead, 0.5),
      ];
    }
    case 'axial': {
      const { length: l, diameter: d, pitch, lead } = body, z = d / 2 + 0.25;
      const bands = look.bands ?? [];
      return [
        cyl(d / 2, l, [0, 0, z], look.color, 'plastic', { rotation: [0, 90, 0] }),
        cyl(lead / 2, pitch, [0, 0, z], COLOR.chrome, 'metal', { rotation: [0, 90, 0] }),
        ...bands.map((color, i) => cyl(d / 2 + 0.02, l * 0.07, [-l / 2 + l * (0.16 + i * (0.68 / Math.max(1, bands.length - 1))), 0, z], color, 'plastic', { rotation: [0, 90, 0] })),
        ...leads(pitch, lead, z),
      ];
    }
    case 'disc': {
      const { diameter: d, thickness, pitch, lead } = body, z = d / 2 + 1.2;
      return [cyl(d / 2, thickness, [0, 0, z], look.color, 'plastic', { rotation: [90, 0, 0] }), ...leads(pitch, lead, z - d / 4)];
    }
  }
}
