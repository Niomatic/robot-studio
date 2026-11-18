import { z } from 'zod';
import type { Command } from '@core/commands';
import { boardById, boardLayout } from '@core/boards';
import { describePcbGraphic, PCB_GRAPHIC_LAYERS, pcbGraphicBox, pcbMask, SILK_MIN_LINE, SILK_MIN_TEXT } from '@core/pcbGraphics';
import { PAD_MASK_RANGE, PAD_PASTE_RANGE } from '@core/pcbPadOverrides';
import type { McpContext, ToolRegistrar } from '../mcp';

const point = z.tuple([z.number(), z.number()]);
const graphic = z.object({
  id: z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/).describe('Stable ID, e.g. "SILK_TITLE" or "MASK_GND_PAD". Setting a graphic of an existing ID replaces it.'),
  layer: z.enum(PCB_GRAPHIC_LAYERS).describe('drawing: the fabrication drawing (KiCad Dwgs.User) — dimensions and notes for the maker, plotted to fabrication/drawing.pdf, never made on the board; it may reach 80 mm past the board. top-silk / bottom-silk: printed ink (the marking). top-mask / bottom-mask: an opening in the solder mask — the copper under it is left bare.'),
  kind: z.enum(['line', 'rect', 'circle', 'polygon', 'text', 'dimension']).describe('dimension: on the drawing layer only — measures from → to.'),
  width: z.number().min(0).max(10).optional().describe(`Stroke in mm: a line's width, an outline's, a text's stroke. Default ${SILK_MIN_LINE} for strokes, 0 for a filled shape, 15 % of the height for text.`),
  locked: z.boolean().optional(),
  points: z.array(point).min(2).max(512).optional().describe('line: an open polyline (2+ points); polygon: a closed simple outline (3+ points). Board mm, origin top-left, +Y down.'),
  from: point.optional().describe('rect: one corner. dimension: the first point measured.'),
  to: point.optional().describe('rect: the opposite corner. dimension: the second point measured.'),
  offset: z.number().optional().describe('dimension: where its line stands, mm to the left of from → to as the board is seen (above a left-to-right one, left of a bottom-to-top one); negative is the other side. Default 5.'),
  center: point.optional().describe('circle: its centre.'),
  radius: z.number().optional().describe('circle: radius in mm.'),
  filled: z.boolean().optional().describe('rect, circle, polygon: filled (default on a mask layer: an opening of that area) or an outline (default on silkscreen).'),
  at: point.optional().describe('text: the centre of the text.'),
  text: z.string().max(120).optional().describe('text: what is printed (Latin, Greek, Cyrillic, digits, signs: what KiCad\'s font draws). Mirrored automatically on a bottom layer.'),
  height: z.number().optional().describe(`text, dimension: capital-letter height in mm (default 1; ${SILK_MIN_TEXT} mm and more prints legibly).`),
  rotation: z.number().optional().describe('text: degrees counter-clockwise.'),
  justify: z.enum(['left', 'center']).optional().describe('text: "left" puts the start of the text at `at` — notes that line up, top side and drawing only; centred by default.'),
}).strict();
const mask = z.object({
  expansion: z.number().min(0).max(1).optional().describe('How far the mask opening stands off every pad, mm (KiCad\'s pad_to_mask_clearance; default 0 — a board house adds its own).'),
  minWeb: z.number().min(0).max(1).optional().describe('The narrowest web of mask kept between two openings, mm (KiCad\'s solder_mask_min_width; default 0).'),
  tentVias: z.boolean().optional().describe('Vias covered by the mask on both sides (default true); false leaves every via bare.'),
}).strict();

/** The silkscreen and the solder mask (brief 155): what an agent prints on a board and where it takes the mask away. */
export function registerPcbGraphicTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const scope = { projectId: z.string().optional(), boardId: z.string().optional() };
  tool('get_pcb_graphics', {
    description: 'Read what is on a board\'s silkscreen and solder mask layers: every graphic (lines, rectangles, circles, polygons, text) with its layer, what it is in words and the box it covers, and the mask settings (opening expansion round pads, minimum web, whether vias are covered). The footprints\' own silkscreen and reference designators are not listed: they come with the parts.',
    input: { boardId: z.string().optional() },
  }, (args) => {
    const boardId = boardById(ctx.store.project, args.boardId).id, pcb = boardLayout(ctx.store.project, boardId);
    return { boardId, layers: PCB_GRAPHIC_LAYERS, mask: pcbMask(pcb), maskIsDefault: !pcb.mask, padsWithTheirOwn: pcb.padOverrides ?? {}, graphics: (pcb.graphics ?? []).map((item) => ({ ...item, what: describePcbGraphic(item), box: pcbGraphicBox(item) })) };
  });
  tool('set_pcb_graphic', {
    description: `Put a graphic on a board's silkscreen or solder mask, or replace the one of that id — as Altium's overlay and solder layers. On top-silk / bottom-silk it is printed: a marking, a label by a connector ("+", "BATT", "GND"), the board's name and revision, an outline, a polarity mark. On top-mask / bottom-mask it is an opening in the mask: the copper under it is left bare — a test or probe pad on a ground pour, a strip of a high-current track to be thickened with solder, a contact area. A text on a mask layer is bare copper lettering. Everything must lie on the board. Keep silkscreen off pads and openings (KiCad's DRC reports "silkscreen clipped by solder mask"), text ${SILK_MIN_TEXT} mm high or more and strokes ${SILK_MIN_LINE} mm or wider (the checks report finer print). An opening that bares copper of two nets side by side is a solder bridge risk (KiCad's DRC reports it). Pass expected (the graphic as read, or null for a new one) to refuse a stale edit. Locked graphics cannot change. One Undo step; the copper fill is not affected.`,
    write: true, input: { ...scope, graphic, expected: z.unknown().optional() },
  }, (args) => run({ type: 'pcb.graphic.set', ...args } as Command));
  tool('move_pcb_graphics', {
    description: 'Move board graphics by [dx, dy] mm together, as one Undo step. Each must stay on the board; locked ones refuse.',
    write: true, input: { ...scope, ids: z.array(z.string()).min(1), delta: point },
  }, (args) => run({ type: 'pcb.graphic.move', ...args } as Command));
  tool('remove_pcb_graphics', {
    description: 'Take board graphics off the silkscreen or mask (a mask opening removed covers its copper again). One Undo step; locked ones refuse.',
    write: true, input: { ...scope, ids: z.array(z.string()).min(1) },
  }, (args) => run({ type: 'pcb.graphic.remove', ...args } as Command));
  tool('lock_pcb_graphic', {
    description: 'Lock or unlock a board graphic: locked, it cannot be moved, edited or removed by a person or an agent.',
    write: true, input: { ...scope, id: z.string(), locked: z.boolean() },
  }, (args) => run({ type: 'pcb.graphic.lock', ...args } as Command));
  tool('set_pcb_mask', {
    description: 'Set how a board\'s solder mask meets its pads and vias: the opening\'s expansion round every pad, the narrowest web kept, and whether vias are covered (tented). Fields left out keep their values; mask: null puts KiCad\'s defaults back (0 mm, 0 mm, vias covered). Written into the native board and its Gerbers. One Undo step.',
    write: true, input: { ...scope, mask: mask.nullable() },
  }, (args) => run({ type: 'pcb.mask.set', ...args } as Command));
  const margin = (range: readonly [number, number], what: string) => z.union([z.number().min(range[0]).max(range[1]), z.literal(false)]).nullable().optional().describe(what);
  tool('draw_pcb_fabrication', {
    description: 'Write the board’s fabrication drawing (brief 159): its outline’s width and height dimensioned, and numbered notes of what the board says — size and shape, copper layers and thickness, dielectric, copper weights, mask and silkscreen per side, finest track and clearances, plated and non-plated holes. Nothing the board does not hold (finish, tolerances) is assumed: add such notes as text on the drawing layer. Made again on each call (ids DIM_BOARD_W, DIM_BOARD_H, FAB_NOTES, FAB_NOTE_n); a locked one and every graphic of your own stay. One Undo step. The fabrication package plots it with the outline to fabrication/drawing.pdf.',
    write: true, input: { ...scope },
  }, (args) => run({ type: 'pcb.drawing.generate', ...args } as Command));
  tool('set_pcb_pad_mask', {
    description: 'Give pads of one placed part their own solder mask and paste, as Altium’s pad properties and KiCad’s local margins (brief 159): mask — the opening’s expansion past the pad in mm (negative shrinks it), or false to cover the pad with mask (a tented pad, nothing to solder or probe there); paste — the stencil aperture’s margin in mm (negative shrinks it, as for a large thermal pad), or false for no paste (a test pad, a pad soldered by hand, a fiducial). null gives a field back to the board’s settings. pads names pad numbers; left out, every pad of the part (paste then only on its surface-mount lands). One Undo step; copper and the fill are not touched. Written into the native KiCad footprint and plotted by KiCad. get_pcb_graphics lists the pads that have their own.',
    write: true, input: { ...scope, partId: z.string(), pads: z.array(z.string()).min(1).optional(), mask: margin(PAD_MASK_RANGE, `Mask expansion in mm, ${PAD_MASK_RANGE[0]} to ${PAD_MASK_RANGE[1]}; false = covered; null = the board's.`), paste: margin(PAD_PASTE_RANGE, `Paste margin in mm, ${PAD_PASTE_RANGE[0]} to ${PAD_PASTE_RANGE[1]}; false = none; null = the land's full paste.`) },
  }, (args) => run({ type: 'pcb.pad.set', ...args } as Command));
}
