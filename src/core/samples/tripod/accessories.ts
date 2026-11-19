import type { PartInput } from '../hexapod/parts';
import { block, drill, facePort, screwSeat } from '../hexapod/kit';
import { onBed } from './head/shared';
import type { Feature } from '../../solid';
import type { Vec2 } from '../../types';

export const BATTERY_CRADLE = 'tripod.battery-cradle';

/** The flange's upper face is the origin, against the lower chassis plate's underside. */
function batteryCradle(): PartInput {
  const screws: Vec2[] = [[-25, -28], [-25, 28], [25, -28], [25, 28]];
  const strapChannels: Feature[] = [-25, 25].flatMap((x) => [-1, 1].map((side) =>
    block([x - 10.5, x + 10.5], side > 0 ? [17.5, 23] : [-23, -17.5], [-31, -6.5], 'cut')));
  const fuseMounts: Feature[] = [-45, 45].flatMap((x) => [
    drill(3.4, [x, 23, -10], [0, -1, 0], 6),
    { op: 'extrude', plane: 'XZ', offset: 18.3, height: 2.6, mode: 'cut', sketch: { type: 'polygon', points: Array.from({ length: 6 }, (_, i): Vec2 => [x + 5.8 / Math.sqrt(3) * Math.cos(i * Math.PI / 3), -10 + 5.8 / Math.sqrt(3) * Math.sin(i * Math.PI / 3)]) } },
    block([x - 3.35, x + 3.35], [18.3, 20.9], [-10, 1], 'cut'),
  ]);

  return {
    id: BATTERY_CRADLE,
    name: 'Battery cradle · 2S 2200 mAh',
    description: 'A suspended tray under the chassis, keeping the battery low. Remove its four flange screws to service the pack. Side rails and end stops locate the nominal 105 × 34 × 17 mm pack; two 20 mm hook-and-loop straps pass through the channels and over the pack. The positive-X connector exit stays open. The battery is a catalogue envelope: measure the purchased pack, including its wrapping, before printing.',
    material: 'PETG',
    process: '3d-print',
    fill: 0.6,
    tolerance: 'c',
    tolerances: [{ feature: 'hole', diameter: 3.4, fit: 'H13', note: 'M3 clearance in the four mounting flanges' }],
    finish: 'as printed; deburr and round every edge that touches the battery or strap',
    note: 'Fit two 20 mm wide hook-and-loop battery straps as separate consumables; neither glue nor an interference fit retains the pack. Select strap length after checking the actual pack and buckle. Install straps and battery before bolting the tray to the chassis; remove the four flange screws for service. Fit the battery with insulation intact and a removable fuse at its output. The pack does not directly power the DS3218 servos: a regulated 6 V rail is required. Check strap retention and tray deflection under the final robot load before use.',
    print: onBed('-z', 'bed', { walls: 4 }),
    steps: [{ op: 'print', note: 'The tray floor on the bed. The two outward mounting flanges and the tops of the strap channels print on supports from the bed; keep support out of the battery space.' },
      { op: 'finish', note: 'Remove supports, deburr the four mounting holes and smooth the battery-contact and strap-channel edges. Trial-fit the actual wrapped pack without compressing or puncturing it.' }],
    color: '#353d47',
    features: [
      block([-58, 58], [-22, 22], [-30, -26]),
      ...[-1, 1].map((side) => block([-58, 58], side > 0 ? [18, 22] : [-22, -18], [-30, 0])),
      // The flange screws sit beside the pack so its tray can be removed without moving the leg joints.
      ...[-1, 1].map((side) => block([-35, 35], side > 0 ? [21, 32] : [-32, -21], [-4, 0])),
      block([-58, -54], [-18, 18], [-27, -12]),
      ...[-1, 1].map((side) => block([54, 58], side > 0 ? [8, 18] : [-18, -8], [-27, -12])),
      ...strapChannels,
      ...fuseMounts,
      ...screws.map(([x, y]) => drill(3.4, [x, y, 1], [0, 0, -1], 6)),
    ],
    ports: [
      facePort('top', [0, 0, 0], [0, 0, 1], 'Upper flange face against the lower chassis underside'),
      facePort('battery', [0, 0, -26], [0, 0, 1], 'Battery underside on the tray floor'),
      facePort('fuse_mount', [-45, 22, -10], [0, 1, 0], 'Two M3 captive nuts carry the removable fuse shelf; fit them before the battery.'),
      ...screws.map(([x, y], i) => screwSeat(`screw_${i + 1}`, [x, y, -4], [0, 0, -1])),
    ],
  };
}

export const t2Accessories = (): PartInput[] => [batteryCradle()];
