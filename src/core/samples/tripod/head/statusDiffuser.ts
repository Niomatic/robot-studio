import type { PartInput } from '../../hexapod/parts';
import { facePort } from '../../hexapod/kit';
import { polar } from '../dims';
import { HEAD_PART, PRINTED, SOLID, onBed, radialBar, sector } from './shared';

/** The ears pass above the flex strip, through the matching roof notches, onto the actual rail. */
export function statusDiffuser(): PartInput {
  return {
    ...PRINTED, fill: 1, id: HEAD_PART.statusDiffuser, name: 'T2 removable frosted status-ring segment', group: 'cover', color: '#e6f1ef',
    description: 'One of three curved translucent-PETG status-ring lenses. A 1.2 mm skin clears the sourced pixels; two integral ears sit on the roof rail with a nominal 0.1 mm removable-adhesive bond line. The matching roof petals have clearance notches, so the lens can be released after the roof is opened without pulling the strip.',
    print: onBed('+z', 'none', { ...SOLID, layer_mm: 0.16 }),
    steps: [{ op: 'print', note: 'Natural translucent PETG, upside down: the upper ring edge and both ears on the bed, so the ears need no support. Trial-fit a short section and both adhesive pads before making all three segments.' },
      { op: 'finish', note: 'Deburr the bed edge without thinning the ears. Frost the exterior uniformly if required. Keep paint, opaque adhesive and debris out of the optical cavity.' }],
    note: 'Nominal radii 103.15–104.35 mm; the pixel envelope ends at 102.875, leaving 0.275 mm radial air clearance. Each segment spans 118.8 degrees, leaving 1.2 degree service seams. Its two 5 mm-wide ears start 0.1 mm above the rail face: use removable neutral-cure silicone or another tested compatible optical-assembly adhesive. The nominal0.1 mm film is a fit allowance, not an adhesive-strength rating. Test heat, retention, transmission and circumferential uniformity with the actual strip; this is not a waterproof or photometrically rated luminaire.',
    features: [sector([[103.15, 0], [104.35, 0], [104.35, 6.1], [103.15, 6.1]], 118.8), ...[-25, 25].map((a) => radialBar(a, 99, 104, 5, [5.1, 6.1]))],
    ports: [-25, 25].map((a, i) => facePort(`seat_${i + 1}`, [...polar(99.8, a), 5], [0, 0, -1], 'Bond-line datum; the printed ear underside is 0.1 mm above this point.')),
  };
}
