import { existsSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';
import { buildPlan, shopMachines } from '@core/build';
import { GAUGE, GAUGE_HOW, GAUGE_LENGTH } from '@core/gauge';
import { SHOPS, SHOP_INFO, type Shop } from '@core/shops';
import { bedPlates, twoCompensation, twoCompensationText, xyCompensation, xyCompensationText } from '@core/slicing';
import { MACHINE_INFO, MACHINE_KINDS, calibrationText, compensation, machineFor, type Machine, type MachineKind } from '@core/workshop';
import type { McpContext, ToolRegistrar } from '../mcp';
import type { WorkshopService } from '../workshop/WorkshopService';

const kind = z.enum(MACHINE_KINDS as [MachineKind, ...MachineKind[]]);
const shop = z.enum(SHOPS as [Shop, ...Shop[]]);
const point = z.object({ nominal: z.number().positive().describe('The size as drawn, mm'), measured: z.number().positive().describe('What came off the machine, mm') }).strict();

/** A machine as an agent reads it: its sizes by name, and each calibration with what it comes to. */
const view = (m: Machine) => ({
  id: m.id,
  name: m.name,
  kind: m.kind,
  is: MACHINE_INFO[m.kind].label,
  ...(m.model ? { model: m.model } : {}),
  size_mm: Object.fromEntries(MACHINE_INFO[m.kind].size.map((label, i) => [label, m.size[i]])),
  ...(m.nozzle_mm ? { nozzle_mm: m.nozzle_mm } : {}),
  ...(m.kerf_mm ? { kerf_mm: m.kerf_mm } : {}),
  materials: m.materials,
  makes: MACHINE_INFO[m.kind].shops,
  ...(m.note ? { note: m.note } : {}),
  // What a calibration asks of a slicer: one that has a number for holes and one for outsides is given both; PrusaSlicer, which has one for both, the number between.
  calibrations: m.calibrations.map((c) => ({ ...c, says: calibrationText(c), slicer: compensation(c), prusaslicer: { ...xyCompensation(compensation(c)), says: xyCompensationText(xyCompensation(compensation(c))) }, twoNumbers: { ...twoCompensation(compensation(c)), says: twoCompensationText(twoCompensation(compensation(c)), 'a slicer of this kind') } })),
  ...(m.kind === 'printer' ? { slicerProfiles: m.slicer ?? null, link: m.link ?? null, firmware: m.firmware ?? 'marlin (not said)', plate: m.plate ?? 'not said — a slicer that names plates slices for its printer profile\'s own plate, else the first the filament is printed on', ...(m.start_gcode ? { start_gcode: m.start_gcode } : {}), ...(m.end_gcode ? { end_gcode: m.end_gcode } : {}) } : {}),
});

/**
 * MCP tools for the workshop (brief 174): the machines the person has, which one a shop's parts are made on,
 * and a printer's calibration — a first estimate by the agent, then the gauge measured with a caliper.
 */
export function registerWorkshopTools(tool: ToolRegistrar, ctx: McpContext, workshop: WorkshopService): void {
  const { store } = ctx;

  tool(
    'get_workshop',
    {
      description:
        'The machines of the person\'s workshop on this computer — 3D printers, laser cutters, milling machines, lathes — each with what it can hold (a printer\'s build volume, a laser\'s bed and thickest sheet, a mill\'s travel, a lathe\'s swing and length), its nozzle or kerf, the materials it is set up for, and a printer\'s calibrations per material (holes and outside sizes as drawn and as they come out; "estimated" until the gauge was measured; with what to tell the slicer). Also which machine each shop\'s parts are made on, whether every made part of the open robot fits its machine, and how the calibration gauge is printed and measured. Read it before you design a made part: the part has to fit the machine it comes off. An empty workshop means nobody has said what the person has: ask them, then set_machine. The workshop belongs to this computer, not to the project.',
    },
    () => {
      const state = workshop.state;
      const plan = buildPlan(store.project, store.lookup);
      return {
        machines: state.machines.map(view),
        madeOn: Object.fromEntries(SHOPS.flatMap((s) => (machineFor(state, s) ? [[s, machineFor(state, s)!.id]] : []))),
        robot: shopMachines(plan.make, state).map((s) => ({
          shop: s.shop,
          is: SHOP_INFO[s.shop].label,
          machine: s.machine?.id ?? null,
          ...(s.machine ? {} : { note: `No machine is set up in this workshop for ${SHOP_INFO[s.shop].label.toLowerCase()}: nothing checks whether these parts fit one.` }),
          parts: s.parts.map((p) => ({ name: p.name, module: p.moduleId, fits: p.fit.fits, ...(p.fit.text ? { why: p.fit.text } : {}) })),
          ...(s.unknownMaterials.length ? { materialsNotSetUp: s.unknownMaterials } : {}),
        })),
        bedPlates: bedPlates().length ? bedPlates() : 'No slicer on this computer names bed plates (OrcaSlicer does: it comes as an add-on — list_addons).',
        gauge: { size_mm: [GAUGE_LENGTH, GAUGE.width, GAUGE.thickness + GAUGE.pegHeight], holes_mm: GAUGE.holes, pegs_mm: GAUGE.pegs, plateWidth_mm: GAUGE.width, how: GAUGE_HOW, tool: 'export_calibration_gauge writes it as an STL' },
        kinds: Object.fromEntries(MACHINE_KINDS.map((k) => [k, { is: MACHINE_INFO[k].label, size: MACHINE_INFO[k].size, makes: MACHINE_INFO[k].shops }])),
      };
    },
  );

  tool(
    'set_machine',
    {
      description:
        'Add a machine to the person\'s workshop, or change one (by its id; a field left out stays as it is). Do it when the person says what they have — "a Bambu A1", "a 60 W CO2 laser with a 600 × 400 bed" — with the real numbers of that machine: look them up in its maker\'s specification, do not guess, and say in "note" where they came from. kind: printer, laser, mill or lathe. size in mm — printer: [bed X, bed Y, height Z]; laser: [bed X, bed Y, thickest sheet it cuts]; mill: [travel X, travel Y, travel Z]; lathe: [swing diameter, length between centres]. A printer has nozzle_mm (0.4 is usual), a laser kerf_mm (about 0.2 for CO2 in 3 mm acrylic). materials are what it is set up for ("PETG", "PLA", "Acrylic 3 mm"). It is kept on this computer, for every project; the person sees it in Build → Workshop and can change it.',
      write: true,
      input: {
        id: z.string().optional().describe('Names the machine: lowercase letters, digits and "-". Left out for a new one: made from its name'),
        name: z.string().optional().describe('What the person calls it; required for a new machine'),
        kind: kind.optional().describe('Required for a new machine'),
        model: z.string().nullable().optional().describe('Maker and model, as its maker names it ("Original Prusa MK4S", "Creality Ender-3 V2"): a 3D printer\'s slicer profiles are found by it'),
        size: z.array(z.number().positive()).min(2).max(3).optional().describe('What it can hold, mm; required for a new machine'),
        nozzle_mm: z.number().positive().nullable().optional(),
        kerf_mm: z.number().positive().nullable().optional(),
        materials: z.array(z.string()).optional(),
        note: z.string().nullable().optional(),
        plate: z.string().max(40).nullable().optional().describe('The bed plate that is on a 3D printer, in the words of a slicer that names plates (get_workshop → bedPlates lists them; OrcaSlicer, an add-on, names six). Only when the person said which plate they print on, or it is known for certain: that slicer then slices for that plate alone — the bed is heated as the filament profile says for it — and refuses a filament that is not printed on it. Not said (null clears it), the studio takes the printer profile\'s own plate, else the first the filament is printed on, and every slice says which. PrusaSlicer knows no plates'),
        firmware: z.enum(['marlin', 'klipper', 'reprapfirmware']).nullable().optional().describe('What a 3D printer runs — look it up for the model, do not ask the person: it decides the G-code dialect when the printer is sliced for with a generic profile. Marlin when not said'),
        start_gcode: z.string().max(4000).nullable().optional().describe('A 3D printer\'s own start G-code, as its maker documents it (a Klipper printer: its START_PRINT macro call), for the generic profile; left out, the printer is homed and heated'),
        end_gcode: z.string().max(4000).nullable().optional().describe('Its own end G-code, for the same; left out, heaters and motors are switched off'),
        slicer: z
          .object({ core: z.string().max(24).optional(), vendor: z.string(), model: z.string(), variant: z.string(), printer: z.string(), print: z.string(), filaments: z.record(z.string(), z.string()).optional() })
          .strict()
          .nullable()
          .optional()
          .describe('A 3D printer\'s profiles in a slicer, by the names list_slicer_profiles gives: what slice_part slices with. core says which slicer by its id (get_slicer lists them) — left out for PrusaSlicer; filaments names one filament profile for each material. null takes them away'),
        link: z
          .object({ kind: z.string(), address: z.string(), fields: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional() })
          .strict()
          .nullable()
          .optional()
          .describe('How a sliced file reaches a 3D printer, as the person tells you: kind "folder" with the full path of a folder (an SD card, a USB stick), or "prusalink", "octoprint", "moonraker" (Klipper) with the printer\'s address on the local network (http://192.168.1.50) — never an address on the Internet. A printer that is reached its maker\'s own way has a kind an add-on brings (get_slicer → linkKinds lists every kind in effect with the "fields" it holds; list_addons the add-ons): "bambu", once the Bambu Lab add-on is installed, with its address and "fields": { "serial": its serial number, "ams": the material in each slot of its AMS in order, "" for an empty one } — find_printers gives address and serial. The key a printer asks for (an API key, an access code) is entered by the person in Build → Workshop: never ask for it, and never put it in the address. null takes the link away'),
      },
    },
    async (a) => {
      // Profiles are kept only when every name is one the installed slicer has.
      const slicerSetup = a.slicer === undefined || a.slicer === null ? a.slicer : ctx.slicer ? await ctx.slicer.checked(a.slicer) : a.slicer;
      return view(workshop.setMachine({ ...a, ...(a.slicer !== undefined ? { slicer: slicerSetup } : {}), ...(a.model === null ? { model: '' } : {}), ...(a.note === null ? { note: '' } : {}) }));
    },
  );

  tool('remove_machine', { description: 'Take a machine out of the workshop, by its id or name, with its calibrations. It cannot be undone: the workshop is not part of a project. Do it when the person asks.', write: true, input: { machine: z.string() } }, (a) => workshop.removeMachine(a.machine));

  tool(
    'choose_machine',
    {
      description: 'Say which machine a shop\'s parts are made on, when the workshop has several that could (two printers): shop is 3d-print, laser-cut, cnc-mill, cnc-turn or sheet-metal; machine its id or name, or null for the first machine that serves the shop.',
      write: true,
      input: { shop, machine: z.string().nullable() },
    },
    (a) => ({ madeOn: Object.fromEntries(SHOPS.flatMap((s) => (machineFor(workshop.choose(a.shop, a.machine), s) ? [[s, machineFor(workshop.state, s)!.id]] : []))) }),
  );

  tool(
    'set_machine_calibration',
    {
      description:
        `Say how a 3D printer's sizes really come out in one material: holes and outside sizes as drawn (nominal) and as they come off the printer (measured), in mm. It replaces the printer's calibration for that material. Two sources. "estimated": your own first calibration, as soon as the printer and the material are known — from what is known of that printer and that filament (its maker's notes, published measurements); be honest and modest: a typical FDM printer prints vertical holes 0.1–0.3 mm small and outsides within 0.1 mm, more on small holes — and say in "note" what the estimate rests on. "measured": the person printed the calibration gauge (export_calibration_gauge: holes Ø${GAUGE.holes.join(', ')}, pegs Ø${GAUGE.pegs.join(', ')} and a ${GAUGE.width} mm width) and read each size with a caliper — enter exactly what they tell you, never a size they did not measure. A measurement always replaces an estimate. The studio then says what to tell the slicer (how much to open holes, how far to move outside walls) and shows it with the printer in Build → Make.`,
      write: true,
      input: {
        machine: z.string().describe('The printer, by id or name'),
        material: z.string().min(1).describe('The material it is for: "PETG"'),
        source: z.enum(['estimated', 'measured']),
        holes: z.array(point).max(24).optional().describe('Holes: drawn and measured diameters'),
        outsides: z.array(point).max(24).optional().describe('Outside sizes (pegs, the plate\'s width): drawn and measured'),
        note: z.string().optional().describe('What an estimate rests on, or how the gauge was printed'),
      },
    },
    (a) => {
      const { machine, calibration } = workshop.setCalibration(a.machine, a);
      return { machine: machine.id, calibration, says: calibrationText(calibration), slicer: compensation(calibration) };
    },
  );

  tool(
    'remove_machine_calibration',
    { description: 'Take a printer\'s calibration for one material away (by the printer\'s id or name, and the material).', write: true, input: { machine: z.string(), material: z.string() } },
    (a) => view(workshop.removeCalibration(a.machine, a.material)),
  );

  tool(
    'export_calibration_gauge',
    {
      description: `Writes the calibration gauge as an STL for the person to print: a ${GAUGE_LENGTH} × ${GAUGE.width} × ${GAUGE.thickness} mm plate with holes Ø${GAUGE.holes.join(', ')} through it (the smallest at the cut-off corner), pegs Ø${GAUGE.pegs.join(', ')} standing on it, and its own ${GAUGE.width} mm width to measure. Made by the CAD kernel, so its sizes are exact. Give "folder" (an existing folder, full path) to write it there; otherwise it goes into the app's exports folder. The answer says where it is and how it is printed and measured: tell the person, and enter what they read with set_machine_calibration (source "measured").`,
      input: { folder: z.string().optional() },
    },
    async (a) => {
      if (a.folder !== undefined && (!isAbsolute(a.folder) || !existsSync(a.folder) || !statSync(a.folder).isDirectory())) throw new Error(`"${a.folder}" is not an existing folder. Give the full path of a folder.`);
      return { ...(await workshop.writeGauge(a.folder ? join(a.folder, 'calibration-gauge.stl') : undefined)), how: GAUGE_HOW };
    },
  );
}
