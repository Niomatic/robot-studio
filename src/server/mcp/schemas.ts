import { z } from 'zod';
import { computeSchema } from './computeTools';
import { actuatorProfileSchema } from './actuatorTools';
import { CATEGORY_LABEL, PROCESS_LABEL, type Category, type ManufacturingProcess } from '@core/types';

/** Zod shapes that several tool files share. */

export const vec3 = z.tuple([z.number(), z.number(), z.number()]);
export const vec2 = z.tuple([z.number(), z.number()]);
export const categories = Object.keys(CATEGORY_LABEL) as [Category, ...Category[]];
export const processes = Object.keys(PROCESS_LABEL) as [ManufacturingProcess, ...ManufacturingProcess[]];

const shapeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('box'), size: vec3.describe('[x, y, z] size in mm') }),
  z.object({ type: z.literal('cylinder'), radius: z.number(), height: z.number(), radiusTop: z.number().optional().describe('Set for a cone/taper') }),
  z.object({ type: z.literal('tube'), outerRadius: z.number(), innerRadius: z.number(), height: z.number() }),
  z.object({ type: z.literal('sphere'), radius: z.number() }),
  z.object({
    type: z.literal('extrude'),
    points: z.array(vec2).describe('Closed XY outline, counter-clockwise'),
    height: z.number(),
    circles: z.array(vec3).optional().describe('Round through-holes as [x, y, radius]'),
    holes: z.array(z.array(vec2)).optional().describe('Polygonal through-holes'),
  }),
]);

export const moduleSchema = z.object({
  id: z.string().describe('Unique id, lowercase, e.g. "custom.gripper-jaw"'),
  name: z.string(),
  category: z.enum(categories).optional().describe('Defaults to "custom"'),
  group: z.enum(['structure', 'motion', 'electronics', 'wiring', 'cover']).optional().describe('The standard group its parts are in (see list_groups). Defaults to the group of the category; say it for a cover, a wire or hose, or a made circuit board.'),
  subcategory: z.string().optional(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  specs: z.record(z.string(), z.union([z.number(), z.string()])).optional().describe('Datasheet values, e.g. {"bore_mm": 8}'),
  mass_g: z.number().optional(),
  footprint: z.object({
    width: z.number(), height: z.number(), name: z.string().optional(),
    pads: z.array(z.object({ number: z.string(), pinId: z.string(), at: vec2, size: vec2, drill: z.number(), shape: z.enum(['circle', 'rect', 'oval']) }).strict()).max(2048).optional(),
    holes: z.array(z.object({ id: z.string(), at: vec2, diameter: z.number() }).strict()).max(128).optional(),
    courtyard: z.array(vec2).max(128).optional(),
    silk: z.array(z.array(vec2).min(2).max(256)).max(512).optional().describe('Silkscreen outlines of the component side, drawn 0.12 mm wide: the outline of the body or of the module it carries, a connector\'s housing, lead lines — closed by repeating the first point. Keep every line 0.2 mm or more off a pad and a hole'),
    silkMarks: z.array(z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('text'), text: z.string().min(1).max(40), at: vec2, size: z.number().min(.8).max(5).describe('Capital height, mm; 0.8–1 for pin names, 1–1.5 for a name'), rotation: z.number().min(-360).max(360).optional().describe('Degrees counter-clockwise, in the footprint frame'), align: z.enum(['left', 'center', 'right']).optional().describe('Where `at` is along the text; vertically it is the middle') }).strict(),
      z.object({ kind: z.literal('fill'), points: z.array(vec2).min(3).max(64).describe('A filled shape: a pin-1 triangle, a polarity bar, a cathode band') }).strict(),
      z.object({ kind: z.literal('dot'), at: vec2, radius: z.number().min(.1).max(3).describe('A filled dot: pin 1') }).strict(),
    ])).max(256).optional().describe('The rest of the silkscreen: pin names beside a header\'s pins, + and - by a polarised part, a pin-1 triangle or dot, what the part is, which end is USB or the antenna. Inside the outline, off pads and holes, 0.8 mm text or larger; leave the middle free for the reference designator'),
    models: z.array(z.object({ assetId: z.string(), offset: vec3, rotation: vec3 }).strict()).max(16).optional(),
    provenance: z.object({ manufacturer: z.string(), mpn: z.string(), revision: z.string(), url: z.string() }).strict().optional(),
    offboardPins: z.array(z.string()).max(2048).optional(), assembly: z.array(z.string()).max(64).optional(),
  }).strict().optional().describe('Actual carrier interface in module XY mm (+Y up): unique physical pad number binds logical pinId; several pads may share one logical ground. Pads define copper size, plated drill and circle/rect/oval shape. holes are NPTH mounting bores. Purchased-module external terminals go in offboardPins, never fictional carrier pads. Model assetIds select bundled STEP/GLB solids, with local mm offsets/Euler XYZ degrees; arbitrary model URLs/paths are unsupported. Include manufacturer/MPN/revision/HTTPS provenance and mating/assembly notes. Mark every footprint on its silkscreen (silk, silkMarks) as a professional board is marked: its outline, pin 1, polarity, the names of a header\'s pins. Omitted pads retain explicitly unverified legacy geometry.'),
  schematicSymbol: z.object({ kind: z.string(), value: z.string().min(1).max(80) }).optional().describe('Standard symbol kind: resistor, capacitor, capacitor-polarized, inductor, connector-2 or connector-3; use numeric pin IDs matching its terminals'),
  geometry: z.object({
    primitives: z.array(
      z.object({
        shape: shapeSchema,
        position: vec3.optional().describe('Centre of the primitive, mm'),
        rotation: vec3.optional().describe('Euler XYZ degrees'),
        color: z.string().optional().describe('"#rrggbb"'),
        material: z.enum(['metal', 'plastic', 'rubber', 'pcb', 'emissive']).optional().describe('emissive draws a self-lit lamp face without adding a scene light'),
      }),
    ),
  }),
  pins: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().optional().describe('The short label printed beside the pin ("EN", "VIN", "IO17", "SDA"); it sets how wide the schematic box is, so no explanation in it'),
        kind: z.enum(['power_in', 'power_out', 'ground', 'io', 'input', 'output', 'passive']),
        functions: z.array(z.string()).optional(),
        gpio: z.string().optional().describe('Firmware pin token, e.g. "13" or "A0"'),
        voltage: z.number().optional().describe('Output voltage of a power_out pin'),
        vmin: z.number().optional(),
        vmax: z.number().optional(),
        side: z.enum(['left', 'right']).optional(),
        pos: vec2.optional().describe('Pad position in the footprint, mm, +Y up'),
      }),
    )
    .optional(),
  ports: z
    .array(
      z.object({
        id: z.string(),
        kind: z.enum(['shaft', 'bore', 'face', 'hole', 'axis']),
        position: vec3,
        axis: vec3.describe('Outward direction'),
        diameter: z.number().optional(),
        length: z.number().optional(),
        note: z.string().optional(),
      }),
    )
    .optional(),
  programmable: z.object({ platform: z.string(), fqbn: z.string().optional(), logicVoltage: z.number() }).optional(),
  compute: computeSchema.optional(),
  actuator: actuatorProfileSchema.nullable().optional().describe('Rotary actuator model with output ratings and source. Null clears it.'),
  manufacturing: z
    .object({ process: z.enum(processes), material: z.string().optional(), note: z.string().optional() })
    .optional()
    .describe('Give this for a custom part that has to be made; leave it out for a standard part that is bought'),
});
