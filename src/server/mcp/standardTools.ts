import { z } from 'zod';
import type { Command } from '@core/commands';
import { FAMILIES, libraryFootprint } from '@core/library/electrical';
import { standardModule, standardPart } from '@core/library/standard';
import { formatValue, parseValue } from '@core/library/values';
import type { ToolRegistrar } from '../mcp';

const families = ['resistor', 'capacitor', 'inductor'] as const;

/** The value an agent gives: a number in base units, or text as a part number writes it ("4k7", "100n", "10 µH"). */
function valueOf(raw: string | number): number {
  if (typeof raw === 'number') return raw;
  const value = parseValue(raw);
  if (value === null) throw new Error(`"${raw}" is not a value. Write it like 10k, 4k7, 100n, 2u2, 10uH — or give a number in ohm, farad or henry.`);
  return value;
}

/** MCP tools for the standard library of board components (brief 134): what there is, and the part for one choice. */
export function registerStandardTools(tool: ToolRegistrar, run: (cmd: Command) => Record<string, unknown>, mainBoard?: () => string): void {
  tool(
    'list_standard_components',
    {
      description:
        'The standard library of board components: resistors, capacitors and inductors, surface-mount and through-hole. They are not listed one by one in the catalog — a standard part is one choice of package, value and rating, and standard_component makes it. Returns, per family and technology: its packages (id, size, the KiCad footprint it uses, power and voltage ratings where every part of that size has them), the value series (IEC 60063) and range, tolerances, and for capacitors the rated voltages, dielectrics and how polarity is marked. Use these instead of defining your own resistor, capacitor or inductor.',
      input: { family: z.enum(families).optional().describe('Only this family') },
    },
    (a) => ({
      idGrammar: 'std.<r|c|l>.<package>.<value>[.<voltage>v][.<dielectric>][.<tolerance>pct] — for example std.r.0603.10k.1pct, std.c.0603.100n.50v.x7r, std.c.tant-b.10u.16v, std.l.pwr-4x4.4u7. Ask standard_component for the id rather than writing it yourself.',
      families: FAMILIES.filter((family) => !a.family || family.family === a.family).map((family) => ({
        family: family.family,
        refPrefix: family.refPrefix,
        unit: family.quantity.unit,
        technologies: family.technologies.map((technology) => ({
          id: technology.id,
          name: technology.name,
          about: technology.summary,
          mounting: technology.mount === 'smd' ? 'surface-mount' : 'through-hole',
          symbol: technology.symbol,
          ...(technology.polarity ? { polarised: technology.polarity } : {}),
          values: { from: formatValue(technology.values.min, family.quantity.unit), to: formatValue(technology.values.max, family.quantity.unit), series: technology.dielectrics ? 'by dielectric' : technology.values.series, ...(technology.values.zero ? { jumper: '0 Ω' } : {}) },
          tolerances_pct: technology.tolerances,
          ...(technology.voltages ? { ratedVoltages_V: technology.voltages } : {}),
          ...(technology.dielectrics ? { dielectrics: technology.dielectrics.map((item) => ({ id: item.id, name: item.name, about: item.note, tolerances_pct: item.tolerances, ratedVoltages_V: item.voltages, series: item.series })) } : {}),
          ...(technology.ratings ? { ratingsFrom: technology.ratings.title } : {}),
          ...(technology.bodyNote ? { note: technology.bodyNote } : {}),
          packages: technology.packages.map((pkg) => {
            const { footprint } = libraryFootprint(pkg.footprint);
            return { id: pkg.id, name: pkg.name, footprint: pkg.footprint, pads: footprint.pads.map((pad) => `${pad.size[0]}×${pad.size[1]} mm${pad.drill ? `, drill ${pad.drill}` : ''}`)[0], padPitch_mm: Math.round((footprint.pads[1].at[0] - footprint.pads[0].at[0]) * 1000) / 1000, ...(pkg.ratings ?? {}) };
          }),
        })),
      })),
    }),
  );

  tool(
    'standard_component',
    {
      description:
        'The standard resistor, capacitor or inductor for one choice of package and value: returns its module id (use it with add_part, like any catalog module), its name, specs, pins and footprint — or says which values, voltages or packages would be valid. With place: true it is also added to the project. A capacitor needs its rated voltage; a polarised one has pin 1 as its positive terminal. Examples: {family: "resistor", package: "0603", value: "10k"}, {family: "capacitor", package: "0603", value: "100n", voltage: 50}, {family: "capacitor", package: "tant-b", value: "10u", voltage: 16}, {family: "capacitor", package: "radial-d8", value: "220u", voltage: 25}, {family: "inductor", package: "pwr-4x4", value: "4u7"}.',
      write: true,
      input: {
        family: z.enum(families),
        package: z.string().describe('A package id from list_standard_components: 0603, 1206, axial-0207, tant-b, can-6.3x5.4, radial-d8, pwr-4x4 …'),
        value: z.union([z.string(), z.number()]).describe('Text such as "10k", "4k7", "100n", "2u2", "10uH", or a number in ohm / farad / henry'),
        tolerance: z.number().optional().describe('Per cent; the usual one of the technology when omitted'),
        voltage: z.number().optional().describe('Rated voltage in volts (capacitors)'),
        dielectric: z.string().optional().describe('Ceramic chip capacitors: x7r (default), x5r or c0g'),
        place: z.boolean().optional().describe('Also add one to the project'),
        name: z.string().optional().describe('With place: what the part is for, e.g. "OE pull-up"'),
        boardId: z.string().optional().describe('With place: the board it is on (see list_boards); the main board when left out — a resistor, capacitor or inductor is always on a board'),
        schematicSheetId: z.string().optional().describe('With place: the drawing sheet within boardId'),
      },
    },
    (a) => {
      const part = standardPart({ family: a.family, package: a.package, value: valueOf(a.value), tolerance: a.tolerance, voltage: a.voltage, dielectric: a.dielectric });
      const def = standardModule(part.id)!;
      const out: Record<string, unknown> = {
        moduleId: def.id,
        name: def.name,
        specs: def.specs,
        symbol: def.schematicSymbol,
        pins: def.pins!.map((pin) => ({ id: pin.id, name: pin.name })),
        footprint: { name: part.pkg.footprint, mounting: def.specs.mounting, pads: def.footprint!.pads, courtyard: def.footprint!.courtyard },
        about: def.description,
      };
      // A passive lives on a board (brief 170): left unassigned it would be on no board's schematic until it was placed.
      if (a.place) out.part = run({ type: 'part.add', moduleId: def.id, name: a.name, boardId: a.boardId ?? mainBoard?.(), schematicSheetId: a.schematicSheetId });
      return out;
    },
  );
}
