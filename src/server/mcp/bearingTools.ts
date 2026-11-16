import { z } from 'zod';
import type { Command } from '@core/commands';
import { BEARING_TYPES } from '@core/library/bearingData';
import { bearingNamed, bearingParts, findBearings, type BearingPart } from '@core/library/bearings';
import type { ToolRegistrar } from '../mcp';

const brief = (part: BearingPart) => ({
  moduleId: part.def.id,
  designation: part.designation,
  kind: part.series.subcategory,
  bore_mm: part.d,
  outer_mm: part.D,
  width_mm: part.width,
  ...(part.C ? { dynamic_load_N: part.C } : {}),
  ...(part.C0 ? { static_load_N: part.C0 } : {}),
  ...(part.def.specs.limiting_speed_rpm ? { limiting_speed_rpm: part.def.specs.limiting_speed_rpm } : {}),
  mass_g: part.def.mass_g,
});

/** MCP tools for the standard library of rolling bearings (brief 148): what there is, and the bearing for a designation or for a place. */
export function registerBearingTools(tool: ToolRegistrar, run: (cmd: Command) => Record<string, unknown>): void {
  tool(
    'list_standard_bearings',
    {
      description:
        'The standard library of rolling bearings: deep-groove, angular-contact and self-aligning ball bearings, cylindrical, needle and tapered roller bearings, thrust bearings, linear bushings, spherical plain and crossed-roller bearings. They are not listed one by one in the catalog: every bearing is a row of its series — its designation ("6204", "NU205", "HK0810", "30204", "51104", "LM8UU"), boundary dimensions as its standard gives them, load ratings as a maker\'s catalogue lists them — and find_bearing gives the module for a designation or for a place. Returns per series: what it is and carries, its standard, bores, the designs and closures (open, Z, ZZ, RS, 2RS) it is made in, examples, and where its rows were read. Use these instead of defining a bearing yourself.',
      input: { type: z.enum(BEARING_TYPES).optional().describe('Only series of this type') },
    },
    (a) => {
      const bySeries = new Map<string, BearingPart[]>();
      for (const part of bearingParts()) {
        if (a.type && part.type !== a.type) continue;
        const list = bySeries.get(part.series.id);
        if (list) list.push(part);
        else bySeries.set(part.series.id, [part]);
      }
      return {
        idGrammar: 'bearing.<kind>.<designation in lower case> — bearing.ball.6204zz, bearing.ball.6204-2rs, bearing.cylindrical.nu205, bearing.needle.hk0810, bearing.tapered.30204, bearing.thrust.51104, bearing.linear.lm8uu. Ask find_bearing for the id rather than writing it yourself.',
        closures: 'A deep-groove bearing is written with its closure after the designation: 6204 (open), 6204Z, 6204ZZ (= 2Z: shields both sides), 6204RS, 6204-2RS (= 2RS1, DDU, LLU: contact seals both sides).',
        total: [...bySeries.values()].reduce((sum, list) => sum + list.length, 0),
        series: [...bySeries.values()].map((list) => {
          const { series } = list[0];
          const bores = list.map((part) => part.d);
          return {
            series: series.id,
            type: series.type,
            name: `${series.subcategory} (${series.noun})`,
            ...(series.standard ? { standard: series.standard } : {}),
            about: series.summary,
            bore_mm: { from: Math.min(...bores), to: Math.max(...bores) },
            bearings: list.length,
            ...(series.designs ? { designs: series.designs.map((design) => ({ prefix: design.prefix, about: design.note })) } : {}),
            ...(series.closures ? { closures: series.closures } : {}),
            ...(series.angle ? { contact_angle_deg: series.angle } : {}),
            ...(series.alias ? { alsoWritten: `${series.alias.to}… for ${series.alias.from}…` } : {}),
            examples: [...new Set(list.map((part) => part.basic))].filter((_, i, basics) => i === 0 || i === Math.floor(basics.length / 2) || i === basics.length - 1),
            readFrom: series.source.title,
          };
        }),
      };
    },
  );

  tool(
    'find_bearing',
    {
      description:
        'The standard bearing for a designation, or the bearings that fit a place. With designation ("6204-2RS", "608ZZ", "NU 205 ECP", "61804-2Z", "HK0810") it returns that bearing — makers\' own spellings of shields and seals are understood, and what a maker adds after the designation (clearance C3, cage, grease) does not change the size. Without one it filters: by bore, by the largest outside diameter and width that fit, by type, by the dynamic load it has to carry, by closure — smallest outside diameter first. Each result has its moduleId (use it with add_part, like any catalog module), boundary dimensions, load ratings where a catalogue lists them, and mass. With place: true the bearing a designation names is also added to the project.',
      write: true,
      input: {
        designation: z.string().optional().describe('The code on the bearing: 6204ZZ, 6204-2RS, NU205, HK0810, 30204, 51104, LM8UU …'),
        type: z.string().optional().describe('A type from list_standard_bearings (deep-groove, angular-contact, cylindrical, needle, drawn-cup, tapered, thrust-ball, linear …) or a word such as "needle", "thrust"'),
        bore_mm: z.number().optional().describe('The shaft it goes on'),
        outer_mm: z.number().optional().describe('The exact outside diameter'),
        max_outer_mm: z.number().optional().describe('The largest outside diameter that fits'),
        max_width_mm: z.number().optional().describe('The largest width that fits'),
        min_dynamic_load_N: z.number().optional().describe('The basic dynamic load rating it needs at least'),
        closure: z.string().optional().describe('open, Z, ZZ, RS or 2RS'),
        limit: z.number().int().min(1).max(100).optional().describe('Default 20'),
        place: z.boolean().optional().describe('With designation: also add one to the project'),
        assemblyId: z.string().optional().describe('With place: the sub-assembly it goes into'),
      },
    },
    (a) => {
      if (a.designation) {
        const named = bearingNamed(a.designation);
        if (!named) throw new Error(`The library has no bearing "${a.designation}". list_standard_bearings shows the series; find_bearing with bore_mm lists what there is for a shaft.`);
        const { part, rest } = named;
        const out: Record<string, unknown> = { ...brief(part), name: part.def.name, specs: part.def.specs, ports: part.def.ports!.map((port) => port.id), about: part.def.description };
        if (rest) out.note = `"${rest}" after the designation is the maker's own (clearance, cage, grease …): the library holds the size, ${part.designation}.`;
        if (a.place) out.part = run({ type: 'part.add', moduleId: part.def.id, ...(a.assemblyId ? { assemblyId: a.assemblyId } : {}) });
        return out;
      }
      const hits = findBearings(a);
      const limit = a.limit ?? 20;
      return { total: hits.length, shown: Math.min(limit, hits.length), bearings: hits.slice(0, limit).map(brief), ...(hits.length > limit ? { note: 'Narrow it with type, max_outer_mm, max_width_mm or closure, or raise limit.' } : {}) };
    },
  );
}
