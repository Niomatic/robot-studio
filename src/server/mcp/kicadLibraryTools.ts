import { z } from 'zod';
import type { Command } from '@core/commands';
import type { KicadLibraries } from '../kicad/KicadLibraries';
import type { ToolRegistrar } from '../mcp';

/** KiCad's symbol and footprint libraries, searched and used as parts of this project (brief 166, S3d). */
export function registerKicadLibraryTools(tool: ToolRegistrar, libraries: KicadLibraries, run: (command: Command) => Record<string, unknown>): void {
  tool('search_kicad_symbols', {
    description: 'Search the symbols of KiCad\'s own libraries (as installed with KiCad 9 or newer: some 20,000 parts — microcontrollers, op-amps, regulators, interfaces, sensors, connectors…) by words of their name, description and keywords: every word must match ("op amp dual", "ATmega328", "LDO 3.3V", "CAN transceiver"). The first search reads the libraries in the background, a few seconds. Each result names its library and symbol, says what it is, and the footprint KiCad gives it, if any. Prefer the catalogue and the standard components (search_catalog, standard_component) for what they hold; use these for chips and parts they do not.',
    input: { query: z.string().min(1), limit: z.number().int().min(1).max(200).optional() },
  }, async ({ query, limit }) => libraries.search(query, limit));
  tool('get_kicad_symbol', {
    description: 'One symbol of KiCad\'s libraries before it is added: its pins (how many), units (an op-amp\'s A and B are units of one chip; they are added as one box), its description, datasheet and keywords, its own footprint, and the footprints its filters allow (Library:Name), the most likely first.',
    input: { library: z.string(), name: z.string() },
  }, async ({ library, name }) => libraries.details(library, name));
  tool('add_kicad_symbol', {
    description: 'Add a part of a symbol of KiCad\'s libraries to the robot, as the window\'s Add → From KiCad does: the symbol becomes a module of this project — its pins with their numbers, names and kinds, on the sides its KiCad drawing gives them, a symbol of several units one box whose pins say their unit (A, B…), Device R/C/L drawn as the studio\'s own symbols — with the footprint named (Library:Name from get_kicad_symbol; its own when left out; null for none) converted to pads; and a part of it is added on boardId / sheetId at at (sheet units) like add_part. One Undo step; adding it again reuses the module. A footprint of a shape the studio does not draw is refused with the reason.',
    write: true,
    input: { library: z.string(), name: z.string(), footprint: z.string().nullable().optional(), partName: z.string().optional(), boardId: z.string().optional(), sheetId: z.string().optional(), at: z.object({ x: z.number(), y: z.number() }).optional() },
  }, async ({ library, name, footprint, partName, boardId, sheetId, at }) => {
    const { module, warnings } = await libraries.module(library, name, footprint);
    const result = run({ type: 'part.addModule', module, ...(partName ? { name: partName } : {}), ...(boardId ? { boardId } : {}), ...(sheetId ? { schematicSheetId: sheetId } : {}), ...(at ? { schematic: at } : {}) });
    return { ...result, ...(warnings.length ? { warnings } : {}) };
  });
}
