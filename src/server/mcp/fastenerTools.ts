import { z } from 'zod';
import type { Command } from '@core/commands';
import { FASTENER_TYPES, HAS_LENGTH, THREADED } from '@core/library/fastenerData';
import { fastenerParts, fastenersNamed, findFasteners, type FastenerPart } from '@core/library/fasteners';
import type { ToolRegistrar } from '../mcp';
import { registerHolePresetTool } from './holePresetTool';

const brief = (part: FastenerPart) => ({
  moduleId: part.def.id,
  designation: part.designation,
  name: part.def.name,
  kind: part.family.subcategory,
  ...(THREADED.includes(part.type) ? { thread: `M${part.d}` } : { diameter_mm: part.d }),
  ...(part.length !== undefined ? { length_mm: part.length } : {}),
  mass_g: part.def.mass_g,
});

/** MCP tools for the standard library of fasteners (brief 148): what there is, and the fastener for a standard and a size. */
export function registerFastenerTools(tool: ToolRegistrar, run: (cmd: Command) => Record<string, unknown>): void {
  registerHolePresetTool(tool);
  tool(
    'list_standard_fasteners',
    {
      description:
        'The standard library of fasteners: socket head cap screws (ISO 4762), button head (ISO 7380-1), countersunk (ISO 10642) and hex head screws (ISO 4017), set screws (ISO 4026 / 4027 / 4029), hex nuts (ISO 4032), thin nuts (ISO 4035), nylon-insert lock nuts (ISO 7040, ISO 10511), plain washers (ISO 7089, small ISO 7092, large ISO 7093-1), retaining rings for shafts and bores (DIN 471, DIN 472) and parallel / dowel pins (ISO 2338, ISO 8734). They are not listed one by one in the catalog: a fastener is a row of its standard\'s table — and, for a screw or a pin, one of the standard\'s nominal lengths — and find_fastener gives the module for a designation or for a need. Returns per family: what it is and where it is used, its standard and the DIN number it is also asked for by, its sizes, its nominal lengths, examples, and where its table was read. Use these instead of defining a screw, a nut, a washer, a circlip or a pin yourself.',
      input: { type: z.enum(FASTENER_TYPES).optional().describe('Only families of this type') },
    },
    (a) => {
      const byFamily = new Map<string, FastenerPart[]>();
      for (const part of fastenerParts()) {
        if (a.type && part.type !== a.type) continue;
        const list = byFamily.get(part.family.id);
        if (list) list.push(part);
        else byFamily.set(part.family.id, [part]);
      }
      return {
        idGrammar: 'fastener.<kind>.<code>-<size in lower case> — fastener.screw.shcs-m3x10, fastener.screw.bhcs-m4x8, fastener.screw.fhcs-m4x10, fastener.screw.hex-m8x25, fastener.setscrew.cup-m4x6, fastener.nut.hex-m3, fastener.nut.lock-m5, fastener.washer.m3, fastener.washer.large-m5, fastener.ring.ext-20, fastener.ring.int-47, fastener.pin.dowel-6x30. Ask find_fastener for the id rather than writing it yourself.',
        ports: 'A screw has "shank": at its seat (under the head; for a countersunk screw the top of its head, for a set screw its socket end), pointing to the tip — mate it onto the hole it goes into. A nut has "bore" and "face", a washer "bore", a retaining ring "bore" (shaft) or "outer" (bore) with "face_a" / "face_b", a pin "axis", "end_a", "end_b".',
        total: [...byFamily.values()].reduce((sum, list) => sum + list.length, 0),
        families: [...byFamily.values()].map((list) => {
          const { family } = list[0];
          const sizes = Object.keys(family.rows);
          return {
            family: family.id,
            type: family.type,
            name: `${family.subcategory} (${family.noun})`,
            standard: family.standard,
            ...(family.also ? { alsoAskedForAs: family.also } : {}),
            about: family.summary,
            ...(THREADED.includes(family.type) ? { threads: sizes } : { diameters_mm: { from: Number(sizes[0]), to: Number(sizes[sizes.length - 1]), count: sizes.length } }),
            ...(family.lengths ? { nominal_lengths_mm: family.lengths, lengthsNote: 'A size is made in the lengths between its own shortest and longest: find_fastener with the thread (or diameter) lists them.' } : {}),
            fasteners: list.length,
            examples: list.filter((_, i) => i === 0 || i === Math.floor(list.length / 2) || i === list.length - 1).map((part) => part.designation),
            readFrom: family.source.title,
          };
        }),
      };
    },
  );

  tool(
    'find_fastener',
    {
      description:
        'The standard fastener for a designation, or the fasteners that fit a need. With designation it returns what the text names, as people and catalogues write it: "ISO 4762 M4x16", "DIN 912 M4x16", "M3x10 SHCS", "button head M4x8", "M5 nyloc", "ISO 7089 M4", "DIN 471 20" (the retaining ring for a 20 mm shaft), "ISO 8734 6x30" (a dowel pin). A screw named without its length gives every standard length of that size. Without a designation it filters: by kind (a type from list_standard_fasteners, a standard such as "ISO 4762" or "DIN 912", or words such as "nut", "washer", "pin"), by thread, by the diameter of a shaft, bore or pin, by length — smallest first. Each result has its moduleId (use it with add_part, like any catalog module); the one fastener a designation names also has its specs — for a screw its head, the key or spanner that turns it, the clearance hole of ISO 273 and the tap drill; for a retaining ring the groove to cut — and its ports. With place: true that fastener is also added to the project.',
      write: true,
      input: {
        designation: z.string().optional().describe('The standard or the kind with the size: "ISO 4762 M4x16", "M3x10 SHCS", "M5 lock nut", "DIN 471 20", "dowel pin 6x30"'),
        kind: z.string().optional().describe('A type (socket-cap, button, countersunk, hex-head, set-screw, hex-nut, lock-nut, washer, ring-external, ring-internal, pin), a standard ("ISO 4762", "DIN 912"), or a word such as "nut", "washer", "screw"'),
        thread: z.string().optional().describe('"M3", "M2.5"'),
        diameter_mm: z.number().optional().describe('For a retaining ring the shaft or the bore; for a pin its diameter'),
        length_mm: z.number().optional().describe('The exact nominal length'),
        min_length_mm: z.number().optional(),
        max_length_mm: z.number().optional().describe('The longest that fits'),
        limit: z.number().int().min(1).max(100).optional().describe('Default 20'),
        place: z.boolean().optional().describe('With a designation that names one fastener: also add it to the project'),
        assemblyId: z.string().optional().describe('With place: the sub-assembly it goes into'),
      },
    },
    (a) => {
      const limit = a.limit ?? 20;
      if (a.designation) {
        const named = fastenersNamed(a.designation);
        if (!named.length) throw new Error(`The library has no fastener "${a.designation}". Name it by its standard or its kind and its size — "ISO 4762 M4x16", "M5 lock nut", "DIN 471 20" — in a length the standard has; list_standard_fasteners shows the families, their sizes and their lengths.`);
        if (named.length > 1) {
          const lengths = HAS_LENGTH.includes(named[0].type) && named.every((part) => part.family === named[0].family);
          return { total: named.length, shown: Math.min(limit, named.length), fasteners: named.slice(0, limit).map(brief), note: lengths ? 'The designation names no length: these are the standard lengths of that size. Name one ("…x16") to get its specs, or to place it.' : 'The designation fits several kinds: name the standard or the kind to get one.' };
        }
        const [part] = named;
        const out: Record<string, unknown> = { ...brief(part), standard: part.family.standard, specs: part.def.specs, ports: part.def.ports!.map((port) => port.id), about: part.def.description };
        if (a.place) out.part = run({ type: 'part.add', moduleId: part.def.id, ...(a.assemblyId ? { assemblyId: a.assemblyId } : {}) });
        return out;
      }
      const hits = findFasteners(a);
      return { total: hits.length, shown: Math.min(limit, hits.length), fasteners: hits.slice(0, limit).map(brief), ...(hits.length > limit ? { note: 'Narrow it with kind, thread, length_mm or max_length_mm, or raise limit.' } : {}) };
    },
  );
}
