import { z } from 'zod';
import { GUIDE_TONES, MAKING_GUIDE_LIMITS, STANDARD_MAKING_GUIDES, SVG_GUIDE_HEIGHT, SVG_GUIDE_WIDTH } from '@core/makingGuides';

const limits = MAKING_GUIDE_LIMITS;
const coordinate = z.number().min(-limits.coordinate).max(limits.coordinate);
const size = z.number().positive().max(limits.size);
const tone = z.enum(GUIDE_TONES).optional();
const paint = {
  fill: tone,
  stroke: tone,
  strokeWidth: z.number().nonnegative().max(limits.strokeWidth).optional(),
  move: z.strictObject({ x: coordinate, y: coordinate }).optional().describe('Translation during this frame, in guide coordinates'),
};

const shape = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('rect'), x: coordinate, y: coordinate, width: size, height: size, rx: z.number().nonnegative().max(limits.size).optional(), ...paint }),
  z.strictObject({ type: z.literal('circle'), cx: coordinate, cy: coordinate, r: size, ...paint }),
  z.strictObject({ type: z.literal('line'), x1: coordinate, y1: coordinate, x2: coordinate, y2: coordinate, ...paint }),
  z.strictObject({ type: z.literal('path'), d: z.string().min(1).max(limits.path).describe('Numeric SVG path data'), ...paint }),
]);

const frame = z.strictObject({
  title: z.string().min(1).max(limits.title),
  description: z.string().min(1).max(limits.description),
  shapes: z.array(shape).min(1).max(limits.shapes),
});

export const makingGuideSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('standard'), id: z.enum(STANDARD_MAKING_GUIDES.map((guide) => guide.id)) }),
  z.strictObject({ kind: z.literal('custom'), title: z.string().min(1).max(limits.title), frames: z.array(frame).min(1).max(limits.frames) }),
]).describe(`An illustrated step from list_making_guides or a custom guide with shapes on a ${SVG_GUIDE_WIDTH} × ${SVG_GUIDE_HEIGHT} canvas`);
