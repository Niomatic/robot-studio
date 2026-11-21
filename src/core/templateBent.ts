import { extrude } from './catalog/helpers';
import type { PartTemplate } from './templates';
import type { Vec2 } from './types';

function arc(center: number, radius: number): Vec2[] {
  const segments = 16;
  return Array.from({ length: segments + 1 }, (_, index) => {
    const angle = index * Math.PI / (2 * segments);
    return [center - radius * Math.cos(angle), center - radius * Math.sin(angle)];
  });
}

export const bentFlange: PartTemplate = {
  id: 'bent_flange',
  name: 'Bent flange',
  description: 'Sheet metal angle with two flat flanges and one 90° bend at a constant thickness.',
  category: 'structure',
  family: 'sheet',
  recommendedProcess: 'sheet-metal',
  params: [
    { key: 'width', label: 'Sheet width', unit: 'mm', default: 40, min: 1, max: 2000 },
    { key: 'base_length', label: 'Flat base length', unit: 'mm', default: 32, min: 1, max: 1500 },
    { key: 'upright_length', label: 'Flat upright length', unit: 'mm', default: 26, min: 1, max: 1500 },
    { key: 'thickness', label: 'Sheet thickness', unit: 'mm', default: 2, min: 0.25, max: 20, step: 0.25 },
    { key: 'inside_radius', label: 'Inside bend radius', unit: 'mm', default: 3, min: 0.25, max: 100, step: 0.25 },
  ],
  build({ width, base_length: base, upright_length: upright, thickness, inside_radius: inside }, color) {
    const outside = inside + thickness;
    const x = outside + base;
    const z = outside + upright;
    const section: Vec2[] = [
      [x, 0], ...arc(outside, outside).reverse(), [0, z], [thickness, z],
      ...arc(outside, inside), [x, thickness],
    ];
    return {
      geometry: { primitives: [extrude(section, width, [0, 0, 0], color, 'metal', { rotation: [90, 0, 0] })] },
      ports: [
        { id: 'base', kind: 'face', position: [outside + base / 2, 0, 0], axis: [0, 0, -1] },
        { id: 'back', kind: 'face', position: [0, 0, outside + upright / 2], axis: [-1, 0, 0] },
      ],
      specs: { size_mm: `${x}×${width}×${z}`, thickness_mm: thickness, bend_angle_deg: 90, inside_bend_radius_mm: inside },
      volume: width * (thickness * (base + upright) + Math.PI * (outside ** 2 - inside ** 2) / 4),
      features: [
        // The two flat flanges meet the quarter annulus at its radial faces.
        { op: 'body', features: [
          { op: 'revolve', angle: 90, sketch: { type: 'rect', width: thickness, height: width, at: [inside + thickness / 2, 0] } },
          { op: 'rotate', angle: 90, axis: [1, 0, 0] },
          { op: 'rotate', angle: 180, axis: [0, 1, 0] },
          { op: 'translate', by: [outside, 0, outside] },
        ] },
        { op: 'box', size: [base, width, thickness], center: [outside + base / 2, 0, thickness / 2] },
        { op: 'box', size: [thickness, width, upright], center: [thickness / 2, 0, outside + upright / 2] },
      ],
    };
  },
};
