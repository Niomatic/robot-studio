import { z } from 'zod';
import type { Command } from '@core/commands';
import { COMPONENT_CATEGORIES, completePins, KEEP_FOOTPRINT, PIN_KINDS, type ComponentSpec } from '@core/componentSpec';
import type { Category, PinKind } from '@core/types';
import { saveComponent } from '../kicad/components';
import type { KicadLibraries } from '../kicad/KicadLibraries';
import type { McpContext, ToolRegistrar } from '../mcp';

/** A component defined from nothing, with a footprint of KiCad's libraries (brief 166, S3e). */
export function registerComponentTools(tool: ToolRegistrar, ctx: McpContext, libraries: KicadLibraries, run: (command: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  tool('search_kicad_footprints', {
    description: 'Search the footprints of KiCad\'s own libraries by words of their Library:Name ("SOIC 8", "QFN-32 5x5", "PinHeader 1x04 2.54 Vertical", "TO-220-3 Vertical"): every word must match. With pins, one named with as many pads comes first. For define_component, or for a KiCad symbol whose own footprint is not wanted (add_kicad_symbol footprint).',
    input: { query: z.string().min(1), pins: z.number().int().min(1).max(2000).optional(), limit: z.number().int().min(1).max(200).optional() },
  }, async ({ query, pins, limit }) => libraries.searchFootprints(query, pins, limit));

  tool('define_component', {
    description: 'Define a component from nothing — a chip, a breakout or a connector that neither the catalogue, the standard components nor KiCad\'s symbol libraries hold — as the window\'s Add → Board component → New does, or change one of the project\'s own (moduleId; its parts follow, a pin it no longer has is taken off its net). Its pins by number (a pin\'s number is its id, and the pad of that number on the footprint is its pad), each with its name, kind (input, output, io, power_in, power_out, ground, passive; left out, it follows from the name) and side of its box (left, right, top, bottom; left out, the first half go left and the rest right, as a DIP is drawn). Its footprint is one of KiCad\'s (Library:Name, search_kicad_footprints), null for none, or left out when changing one to keep its own. With place, a part of it is added there (boardId, sheetId, x / y the symbol\'s middle on the sheet, name) — one Undo step. What does not fit is said: a pin with no pad of its number, a pad with no pin.',
    write: true,
    input: {
      moduleId: z.string().optional().describe('One of this project\'s own components, to change'),
      name: z.string().min(1).max(80),
      prefix: z.string().regex(/^[A-Z]{1,4}$/).optional().describe('Designator letters; default U'),
      category: z.enum(COMPONENT_CATEGORIES as [Category, ...Category[]]).optional().describe('Default custom'),
      description: z.string().max(1000).optional(),
      pins: z.array(z.object({ number: z.string().min(1).max(16), name: z.string().max(40).optional(), kind: z.enum(PIN_KINDS as [PinKind, ...PinKind[]]).optional(), side: z.enum(['left', 'right', 'top', 'bottom']).optional() }).strict()).min(1).max(512),
      footprint: z.string().nullable().optional(),
      place: z.object({ boardId: z.string().optional(), sheetId: z.string().optional(), x: z.number().optional(), y: z.number().optional(), name: z.string().optional() }).strict().optional(),
    },
  }, async ({ moduleId, name, prefix, category, description, pins, footprint, place }) => {
    const own = moduleId ? store.project.customModules.find((def) => def.id === moduleId) : undefined;
    const spec: ComponentSpec = {
      name, prefix: prefix ?? own?.refPrefix ?? 'U', category: category ?? (own && COMPONENT_CATEGORIES.includes(own.category) ? own.category : 'custom'),
      description: description ?? own?.description ?? '', pins: completePins(pins),
      footprint: footprint === undefined ? (own?.footprint ? KEEP_FOOTPRINT : null) : footprint,
    };
    const at = place && place.x !== undefined && place.y !== undefined ? { x: place.x, y: place.y } : undefined;
    return saveComponent(spec, { moduleId, ...(place ? { place: { boardId: place.boardId, sheetId: place.sheetId, name: place.name, at } } : {}) }, { store, libraries, run });
  });
}
