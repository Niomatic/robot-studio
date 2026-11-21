import type { MakingOp, MakingStep } from './types';
import { MAX_SCHEMATIC_IMAGE_BYTES, validateSchematicImageDataUrl } from './schematicAppearanceImage';

export const SVG_GUIDE_WIDTH = 320;
export const SVG_GUIDE_HEIGHT = 180;
export const GUIDE_TONES = ['part', 'tool', 'hardware', 'accent', 'muted', 'none'] as const;
export const MAKING_GUIDE_LIMITS = { title: 80, description: 360, frames: 12, shapes: 48, coordinate: 640, size: 640, strokeWidth: 24, path: 2048 } as const;
export const MAKING_GUIDE_DETAIL_LIMITS = {
  text: 2000, images: 4, totalImages: 8, alt: 160, caption: 360,
  dataUrl: Math.ceil(MAX_SCHEMATIC_IMAGE_BYTES / 3) * 4 + 32,
} as const;

type GuideTone = (typeof GUIDE_TONES)[number];
type GuideAppearance = { fill?: GuideTone; stroke?: GuideTone; strokeWidth?: number; move?: { x: number; y: number } };

export type GuideShape = GuideAppearance & (
  | { type: 'rect'; x: number; y: number; width: number; height: number; rx?: number }
  | { type: 'circle'; cx: number; cy: number; r: number }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'path'; d: string }
);

export interface MakingGuidePhase {
  title: string;
  description: string;
}

export interface CustomMakingGuideFrame extends MakingGuidePhase {
  shapes: GuideShape[];
}

export interface MakingGuideImage {
  alt: string;
  dataUrl: string;
  caption?: string;
}

export interface MakingGuideDetail {
  /** One-based position in the standard or custom guide. */
  phase: number;
  text?: string;
  images?: MakingGuideImage[];
}

export type MakingGuideRef = (
  | { kind: 'standard'; id: MakingGuideId }
  | { kind: 'custom'; title: string; frames: CustomMakingGuideFrame[] }
) & { details?: MakingGuideDetail[] };

type GuideTemplate = {
  id: string;
  title: string;
  summary: string;
  operations: readonly MakingOp[];
  phases: readonly [MakingGuidePhase, MakingGuidePhase, MakingGuidePhase];
};

export const STANDARD_MAKING_GUIDES = [
  {
    id: 'nut-in-pocket', title: 'Seat a nut in a pocket', summary: 'Fit a specified nut into a pocket that holds it while the screw is fitted.', operations: ['insert'],
    phases: [
      { title: 'Find the pocket', description: 'Locate the nut pocket and identify its opening and the screw hole on the drawing.' },
      { title: 'Seat the nut', description: 'Align the nut with the pocket and slide it to its seat as shown in the part notes.' },
      { title: 'Check the alignment', description: 'Check that the nut sits flat and that its thread lines up with the screw hole.' },
    ],
  },
  {
    id: 'heat-set-insert', title: 'Fit a heat-set insert', summary: 'Seat a specified heat-set insert in its prepared hole.', operations: ['insert'],
    phases: [
      { title: 'Align the insert', description: 'Confirm the insert and hole against the drawing. Use the insert supplier’s specified tool and settings.' },
      { title: 'Seat the insert', description: 'Keep the insert aligned with the hole as it is seated to the specified depth.' },
      { title: 'Let it cool and inspect', description: 'When cool, inspect the insert’s depth, alignment, and threads before fitting a screw.' },
    ],
  },
  {
    id: 'press-bearing', title: 'Press a bearing into a housing', summary: 'Fit a specified bearing into its housing by loading the outer ring.', operations: ['insert'],
    phases: [
      { title: 'Line up the bearing', description: 'Locate the housing seat and orient the bearing as shown in the part notes. Position the support and tool for the outer ring.' },
      { title: 'Seat the bearing', description: 'Follow the bearing maker’s fitting instructions. Keep the bearing square and apply fitting force through the outer ring.' },
      { title: 'Check the seat', description: 'Check the specified seating depth and confirm the bearing turns as expected.' },
    ],
  },
  {
    id: 'drill-hole', title: 'Drill a hole', summary: 'Make a hole at the location, diameter, and depth shown on the drawing.', operations: ['drill'],
    phases: [
      { title: 'Locate the hole', description: 'Find the hole centre and drawing datum. Secure the work and select the specified drill.' },
      { title: 'Drill the hole', description: 'Keep the drill aligned to the specified axis and use the setup for the required depth.' },
      { title: 'Inspect the hole', description: 'Check the hole location, diameter, and specified depth. Inspect the entry and exit edges.' },
    ],
  },
  {
    id: 'tap-hole', title: 'Tap a hole', summary: 'Make the specified internal thread in a prepared hole.', operations: ['thread'],
    phases: [
      { title: 'Check the prepared hole', description: 'Identify the specified thread and verify the prepared hole against the drawing and tapping setup.' },
      { title: 'Tap the thread', description: 'Align the specified tap with the hole axis and follow the tapping procedure for the required thread depth.' },
      { title: 'Inspect the thread', description: 'Clear loose chips and verify the thread with the specified inspection method.' },
    ],
  },
  {
    id: 'ream-hole', title: 'Ream a hole', summary: 'Finish a prepared hole to the specified diameter and fit.', operations: ['ream'],
    phases: [
      { title: 'Verify the prepared hole', description: 'Check that the hole and its machining allowance match the specified reaming setup.' },
      { title: 'Ream to size', description: 'Align the specified reamer with the prepared hole and follow the setup through the required depth.' },
      { title: 'Measure the finished hole', description: 'Use the specified measuring method to confirm the finished diameter and fit.' },
    ],
  },
  {
    id: 'bore-hole', title: 'Bore a hole', summary: 'Enlarge or finish an existing hole with a boring tool.', operations: ['bore'],
    phases: [
      { title: 'Set the boring tool', description: 'Identify the specified axis, diameter, and depth. Set up the boring tool in the supported workpiece.' },
      { title: 'Bore to size', description: 'Machine the existing hole to the drawing dimensions using the specified setup.' },
      { title: 'Measure the bore', description: 'Verify the diameter, depth, and any fit or alignment called out on the drawing.' },
    ],
  },
  {
    id: 'countersink', title: 'Countersink a hole', summary: 'Cut a conical seat around a hole for a countersunk fastener.', operations: ['countersink'],
    phases: [
      { title: 'Align the countersink', description: 'Locate the hole and use the tool angle specified for the seat.' },
      { title: 'Cut the conical seat', description: 'Keep the tool centred on the hole and cut to the seat diameter or depth shown on the drawing.' },
      { title: 'Check the fastener seat', description: 'Verify the seat dimensions and the specified position of the fastener head.' },
    ],
  },
  {
    id: 'counterbore', title: 'Counterbore a hole', summary: 'Cut a flat-bottomed recess around a hole for a fastener head.', operations: ['counterbore'],
    phases: [
      { title: 'Align the counterbore', description: 'Locate the existing hole and select the tool for the specified recess diameter and depth.' },
      { title: 'Cut the recess', description: 'Keep the tool centred on the hole and cut the flat-bottomed seat to the specified depth.' },
      { title: 'Check the recess', description: 'Measure the recess diameter and depth, and check that the fastener head seats as specified.' },
    ],
  },
  {
    id: 'deburr', title: 'Deburr an edge', summary: 'Remove a raised burr from the specified edge while preserving its dimensions.', operations: ['deburr'],
    phases: [
      { title: 'Find the burr', description: 'Inspect the specified edge and support the part. Choose the tool called for by the process.' },
      { title: 'Remove the burr', description: 'Work along the edge, following the drawing’s edge break or other finish requirement.' },
      { title: 'Inspect the edge', description: 'Check the finished edge and the nearby surfaces against the drawing.' },
    ],
  },
  {
    id: 'sheet-bend', title: 'Bend sheet metal', summary: 'Form a bend along the specified line and in the specified direction.', operations: ['bend'],
    phases: [
      { title: 'Locate the bend', description: 'Find the bend line, direction, and inside radius on the drawing. Use the tooling specified for the sheet.' },
      { title: 'Form the bend', description: 'Position the sheet against the setup references and form the bend in the specified direction.' },
      { title: 'Check the angle', description: 'Verify the finished bend angle, inside radius, and flange dimensions against the drawing.' },
    ],
  },
] as const satisfies readonly GuideTemplate[];

export type MakingGuideId = (typeof STANDARD_MAKING_GUIDES)[number]['id'];
export type StandardMakingGuide = GuideTemplate & { id: MakingGuideId };

export function standardMakingGuide(id: string): StandardMakingGuide | undefined {
  return STANDARD_MAKING_GUIDES.find((guide) => guide.id === id);
}

const DEFAULT_GUIDE: Partial<Record<MakingOp, MakingGuideId>> = {
  drill: 'drill-hole', ream: 'ream-hole', bore: 'bore-hole', countersink: 'countersink', counterbore: 'counterbore', deburr: 'deburr', bend: 'sheet-bend',
};

/** Legacy mixed operations need enough information to identify the illustrated procedure. */
export function inferMakingGuide(step: MakingStep): MakingGuideRef | undefined {
  if (step.guide) return step.guide;
  const note = step.note?.trim() ?? '';
  const onShaft = step.on?.some((ref) => ref.feature === 'shaft');
  let id = DEFAULT_GUIDE[step.op];
  if (step.op === 'insert') {
    if (/^(?:(?:seat|fit|slide|place|insert|put)\s+)?(?:an?\s+|the\s+)?(?:M\d+(?:\.\d+)?\s+)?nut\s+into\s+(?:the\s+)?pocket\b/i.test(note)) id = 'nut-in-pocket';
    else if (/^(?:(?:seat|fit|install)\s+)?(?:an?\s+|the\s+)?(?:M\d+(?:\.\d+)?\s*(?:[×x]\s*\d+(?:\.\d+)?\s*)?)?heat[- ]set insert\b/i.test(note)) id = 'heat-set-insert';
    else if (!onShaft && !/\bshafts?\b/i.test(note) && /^press\b[^.;]*\bbearings?\b[^.;]*\binto\b[^.;]*\b(housing|seat|bore)\b/i.test(note)) id = 'press-bearing';
  }
  if (step.op === 'thread' && !onShaft && /^tap\b/i.test(note)) id = 'tap-hole';
  return id ? { kind: 'standard', id } : undefined;
}

const limits = MAKING_GUIDE_LIMITS;

function object(raw: unknown, at: string): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${at} must be an object.`);
  return raw as Record<string, unknown>;
}

function plainText(raw: unknown, max: number, at: string): string {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > max || /[<>]/.test(raw)) {
    throw new Error(`${at} must be plain text between 1 and ${max} characters.`);
  }
  return raw.trim();
}

function list(raw: unknown, max: number, at: string): unknown[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > max) throw new Error(`${at} must be a list of 1 to ${max} entries.`);
  return Array.from(raw);
}

function number(raw: unknown, min: number, max: number, at: string): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < min || raw > max) {
    throw new Error(`${at} must be a finite number between ${min} and ${max}.`);
  }
  return raw;
}

function positiveSize(raw: unknown, at: string): number {
  const value = number(raw, 0, limits.size, at);
  if (value === 0) throw new Error(`${at} must be greater than zero.`);
  return value;
}

const coordinate = (raw: unknown, at: string): number => number(raw, -limits.coordinate, limits.coordinate, at);

function tone(raw: unknown, at: string): GuideTone {
  const value = GUIDE_TONES.find((entry) => entry === raw);
  if (!value) throw new Error(`${at} must be one of ${GUIDE_TONES.join(', ')}.`);
  return value;
}

const PATH_NUMBER = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/g;

function pathData(raw: unknown, at: string): string {
  const d = plainText(raw, limits.path, at);
  const values = d.match(PATH_NUMBER) ?? [];
  const commands = d.replace(PATH_NUMBER, '').replace(/[,\s]/g, '');
  if (!/^[Mm]\s*[+\-.0-9]/.test(d) || !/^[MmZzLlHhVvCcSsQqTtAa]+$/.test(commands) || values.length < 2) {
    throw new Error(`${at} must contain SVG path commands and numbers.`);
  }
  values.forEach((value) => coordinate(Number(value), at));
  return d;
}

function shape(raw: unknown, at: string): GuideShape {
  const value = object(raw, at);
  const appearance: GuideAppearance = {};
  if (value.fill !== undefined) appearance.fill = tone(value.fill, `${at}.fill`);
  if (value.stroke !== undefined) appearance.stroke = tone(value.stroke, `${at}.stroke`);
  if (value.strokeWidth !== undefined) appearance.strokeWidth = number(value.strokeWidth, 0, limits.strokeWidth, `${at}.strokeWidth`);
  if (value.move !== undefined) {
    const move = object(value.move, `${at}.move`);
    appearance.move = { x: coordinate(move.x, `${at}.move.x`), y: coordinate(move.y, `${at}.move.y`) };
  }
  switch (value.type) {
    case 'rect': return { type: 'rect', ...appearance, x: coordinate(value.x, `${at}.x`), y: coordinate(value.y, `${at}.y`), width: positiveSize(value.width, `${at}.width`), height: positiveSize(value.height, `${at}.height`), ...(value.rx === undefined ? {} : { rx: number(value.rx, 0, limits.size, `${at}.rx`) }) };
    case 'circle': return { type: 'circle', ...appearance, cx: coordinate(value.cx, `${at}.cx`), cy: coordinate(value.cy, `${at}.cy`), r: positiveSize(value.r, `${at}.r`) };
    case 'line': return { type: 'line', ...appearance, x1: coordinate(value.x1, `${at}.x1`), y1: coordinate(value.y1, `${at}.y1`), x2: coordinate(value.x2, `${at}.x2`), y2: coordinate(value.y2, `${at}.y2`) };
    case 'path': return { type: 'path', ...appearance, d: pathData(value.d, `${at}.d`) };
    default: throw new Error(`${at}.type must be rect, circle, line, or path.`);
  }
}

function guideImage(raw: unknown, at: string): MakingGuideImage {
  const image = object(raw, at);
  const { alt, caption } = MAKING_GUIDE_DETAIL_LIMITS;
  let dataUrl: string;
  try {
    dataUrl = validateSchematicImageDataUrl(image.dataUrl);
  } catch {
    throw new Error(`${at}.dataUrl must be a valid base64 PNG, JPEG or WebP image of at most 256 KiB and 2048 pixels per side.`);
  }
  return {
    alt: plainText(image.alt, alt, `${at}.alt`),
    dataUrl,
    ...(image.caption === undefined ? {} : { caption: plainText(image.caption, caption, `${at}.caption`) }),
  };
}

function guideDetails(raw: unknown, phases: number, at: string): { details?: MakingGuideDetail[] } {
  if (raw === undefined) return {};
  const limits = MAKING_GUIDE_DETAIL_LIMITS;
  const seen = new Set<number>();
  let total = 0;
  const details = list(raw, phases, at).map((rawDetail, index): MakingGuideDetail => {
    const entry = `${at}[${index}]`;
    const detail = object(rawDetail, entry);
    const phase = number(detail.phase, 1, phases, `${entry}.phase`);
    if (!Number.isInteger(phase) || seen.has(phase)) throw new Error(`${entry}.phase must be a unique whole phase number.`);
    seen.add(phase);
    const text = detail.text === undefined ? undefined : plainText(detail.text, limits.text, `${entry}.text`);
    const images = detail.images === undefined ? undefined : list(detail.images, limits.images, `${entry}.images`);
    if (!text && !images) throw new Error(`${entry} must contain text or images.`);
    total += images?.length ?? 0;
    if (total > limits.totalImages) throw new Error(`${at} can hold at most ${limits.totalImages} images across all phases.`);
    return {
      phase,
      ...(text ? { text } : {}),
      ...(images ? { images: images.map((image, i) => guideImage(image, `${entry}.images[${i}]`)) } : {}),
    };
  });
  return { details: details.sort((a, b) => a.phase - b.phase) };
}

export function normalizeMakingGuide(raw: unknown, op: MakingOp, at = 'guide'): MakingGuideRef {
  const guide = object(raw, at);
  if (guide.kind === 'standard') {
    const standard = typeof guide.id === 'string' ? standardMakingGuide(guide.id) : undefined;
    if (!standard) throw new Error(`${at}.id must name a standard making guide.`);
    if (!standard.operations.includes(op)) throw new Error(`${at}.id '${standard.id}' cannot be used for '${op}'.`);
    return { kind: 'standard', id: standard.id, ...guideDetails(guide.details, standard.phases.length, `${at}.details`) };
  }
  if (guide.kind !== 'custom') throw new Error(`${at}.kind must be 'standard' or 'custom'.`);
  const title = plainText(guide.title, limits.title, `${at}.title`);
  const frames = list(guide.frames, limits.frames, `${at}.frames`).map((rawFrame, i) => {
    const frameAt = `${at}.frames[${i}]`;
    const frame = object(rawFrame, frameAt);
    return {
      title: plainText(frame.title, limits.title, `${frameAt}.title`),
      description: plainText(frame.description, limits.description, `${frameAt}.description`),
      shapes: list(frame.shapes, limits.shapes, `${frameAt}.shapes`).map((entry, j) => shape(entry, `${frameAt}.shapes[${j}]`)),
    };
  });
  return { kind: 'custom', title, frames, ...guideDetails(guide.details, frames.length, `${at}.details`) };
}
