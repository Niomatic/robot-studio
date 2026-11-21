import { box, extrude, rectPoints } from './catalog/helpers';
import type { PartTemplate } from './templates';
import type { Vec2, Vec3 } from './types';

export const stockBlock: PartTemplate = {
  id: 'stock_block',
  name: 'Stock block',
  description: 'Rectangular billet with its bottom face on Z = 0. Start here for milling or solid primitives.',
  category: 'structure',
  family: 'stock',
  params: [
    { key: 'width', label: 'Width (X)', unit: 'mm', default: 60, min: 1, max: 2000 },
    { key: 'depth', label: 'Depth (Y)', unit: 'mm', default: 40, min: 1, max: 2000 },
    { key: 'height', label: 'Height (Z)', unit: 'mm', default: 16, min: 0.5, max: 1000, step: 0.5 },
  ],
  build({ width, depth, height }, color) {
    const size: Vec3 = [width, depth, height];
    const center: Vec3 = [0, 0, height / 2];
    return {
      geometry: { primitives: [box(size, center, color, 'metal')] },
      ports: [
        { id: 'top', kind: 'face', position: [0, 0, height], axis: [0, 0, 1] },
        { id: 'bottom', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] },
      ],
      specs: { size_mm: size.join('×') },
      volume: width * depth * height,
      features: [{ op: 'box', size, center }],
    };
  },
};

function slotPoints(length: number, width: number): Vec2[] {
  // At the full corner radius two opposing quadrants share each end point.
  return rectPoints(length, width, width / 2, 12).filter(([x, y], i, points) => i === 0 || x !== points[i - 1][0] || y !== points[i - 1][1]);
}

export const slottedPlate: PartTemplate = {
  id: 'slotted_plate',
  name: 'Slotted plate',
  description: 'Flat mounting panel with a rounded through-slot for adjustment, laser cutting or milling.',
  category: 'structure',
  family: 'profiles',
  params: [
    { key: 'width', label: 'Width (X)', unit: 'mm', default: 100, min: 5, max: 2000 },
    { key: 'depth', label: 'Depth (Y)', unit: 'mm', default: 36, min: 5, max: 2000 },
    { key: 'thickness', label: 'Thickness', unit: 'mm', default: 3, min: 0.5, max: 100, step: 0.5 },
    { key: 'slot_length', label: 'Slot length', unit: 'mm', default: 42, min: 2, max: 1998 },
    { key: 'slot_width', label: 'Slot width', unit: 'mm', default: 7, min: 1, max: 1998, step: 0.1 },
  ],
  build({ width, depth, thickness, slot_length: length, slot_width: slotWidth }, color) {
    if (length < slotWidth) throw new Error('Slot length must be at least its width.');
    if (length + 2 > width || slotWidth + 2 > depth) throw new Error('Leave at least 1 mm of plate around the slot.');
    const radius = slotWidth / 2;
    const faceRest = -(depth + slotWidth) / 4;
    const slot = length === slotWidth ? { type: 'circle' as const, radius } : { type: 'rect' as const, width: length, height: slotWidth, radius };
    const cutout = slot.type === 'circle' ? { circles: [[0, 0, radius] as Vec3] } : { holes: [slotPoints(length, slotWidth)] };
    return {
      geometry: { primitives: [extrude(rectPoints(width, depth), thickness, [0, 0, thickness / 2], color, 'metal', cutout)] },
      ports: [
        { id: 'top', kind: 'face', position: [0, faceRest, thickness], axis: [0, 0, 1] },
        { id: 'bottom', kind: 'face', position: [0, faceRest, 0], axis: [0, 0, -1] },
      ],
      specs: { size_mm: `${width}×${depth}×${thickness}`, slot_length_mm: length, slot_width_mm: slotWidth },
      volume: (width * depth - (length - slotWidth) * slotWidth - Math.PI * radius ** 2) * thickness,
      features: [
        { op: 'extrude', sketch: { type: 'rect', width, height: depth }, height: thickness },
        { op: 'extrude', mode: 'cut', sketch: slot, height: thickness },
      ],
    };
  },
};
