import { filamentSettings, materialSettingFor, type FilamentSettings, type MaterialSetting } from '../materialSettings';
import { SHOPS, type Shop } from '../shops';
import { coreOf, filamentFor, slicerSpec, twoCompensation, xyCompensation, type Compensation, type TwoCompensation, type XyCompensation } from '../slicing';
import type { PrintSettings, ModuleDef } from '../types';
import { calibrationFor, compensation, fitOf, machineFor, machinesFor, type Calibration, type Fit, type Machine, type Workshop } from '../workshop';
import type { MakeGroup } from './make';

/**
 * The made parts against the machines of this workshop (brief 174): for each shop the machine its parts come
 * off, whether every part fits it, and what the machine is not set up for. It is not a fault of the design —
 * the same robot is made on a larger printer elsewhere — so it is told with the build, not among the issues.
 */

export interface PartFit {
  moduleId: string;
  name: string;
  fit: Fit;
}

export interface ShopMachine {
  shop: Shop;
  /** The machine this shop's parts are made on; absent while the workshop has none for it. */
  machine?: Machine;
  /** Every machine of the workshop that could make them. */
  choices: Machine[];
  /** The parts whose size is known, each against the machine. */
  parts: PartFit[];
  /** Materials of this shop's parts the machine is not set up for. */
  unknownMaterials: string[];
  /** The machine's calibration for each material of this shop's parts that has one. */
  calibrations: Calibration[];
  /** The machine's setting for each material (and sheet thickness) of this shop's parts that has one. */
  settings: MaterialSetting[];
}

/** Every shop that has parts and can have a machine, with the machine it is made on. */
export function shopMachines(make: MakeGroup[], workshop: Workshop): ShopMachine[] {
  const out: ShopMachine[] = [];
  for (const shop of SHOPS) {
    const groups = make.filter((g) => g.shop === shop);
    if (!groups.length || shop === 'pcb' || shop === 'other') continue;
    const machine = machineFor(workshop, shop);
    const materials = [...new Set(groups.flatMap((g) => (g.material ? [g.material] : [])))];
    const known = new Set(machine?.materials.map((m) => m.toLowerCase()));
    out.push({
      shop,
      ...(machine ? { machine } : {}),
      choices: machinesFor(workshop, shop),
      parts: machine ? groups.flatMap((g) => g.items).flatMap((i) => (i.size_mm ? [{ moduleId: i.moduleId, name: i.name, fit: fitOf(i.size_mm, machine, i.print?.down) }] : [])) : [],
      // A machine that lists no material says nothing about materials: nothing is missing.
      unknownMaterials: machine && known.size ? materials.filter((m) => !known.has(m.toLowerCase())) : [],
      calibrations: machine ? materials.flatMap((m) => calibrationFor(machine, m) ?? []) : [],
      settings: machine ? [...new Set(groups.flatMap((g) => g.items.flatMap((i) => materialSettingFor(machine.materialSettings, g.material, i.sheet_mm) ?? [])))] : [],
    });
  }
  return out;
}

/** The parts that fit no way round on the machine they are made on: what stops the making. */
export const tooBig = (machines: ShopMachine[]): { part: string; machine: string; text: string }[] => machines.flatMap((s) => s.parts.filter((p) => p.fit.fits === 'no').map((p) => ({ part: p.name, machine: s.machine!.name, text: p.fit.text! })));

/** What a printed part would be sliced with on a printer: its filament profile, what its calibration comes to in that printer's slicer, its own settings — and all of it as one word. */
export interface SlicePlan {
  /** The filament profile of the part's material; absent while the printer names none for it. */
  filament?: string;
  /** A slicer with one number for every wall: that number, and what stays off. */
  xy?: XyCompensation;
  /** A slicer with a number for holes and one for outsides. */
  both?: TwoCompensation;
  /** The same as the slicer is handed it. */
  compensation?: Compensation;
  /** The bed plate said to be on the printer, where its slicer names plates: the part is then sliced for it and no other. */
  plate?: string;
  /** The part's print settings — its material's on this printer, then its own over them — which the slicer lays over its profiles in its own words. */
  print?: PrintSettings;
  /** The printer's setting for the part's material: temperatures, flow, fan, retraction as the slicer is told them. */
  filament_settings?: FilamentSettings;
  /** A print profile the material's setting names instead of the printer's own. */
  printProfile?: string;
  /** The material's setting it comes from. */
  setting?: MaterialSetting;
  /** Names the part as it is, its settings and the printer's setup: a slice made under another word is out of date. */
  key: string;
  /** The printer names no profiles of its maker: a generic profile is made from its own numbers. */
  generic?: boolean;
}

/** Any printer can be sliced for: with its maker's profiles where it names them, else with a generic one. Undefined for a machine that is no printer. */
export function slicePlan(def: Pick<ModuleDef, 'solid' | 'manufacturing'>, machine: Machine): SlicePlan | undefined {
  if (machine.kind !== 'printer') return undefined;
  const setup = machine.slicer;
  const material = def.manufacturing?.material;
  // The material's print structure on this printer, and the part's own settings over it.
  const setting = materialSettingFor(machine.materialSettings, material);
  const own = def.manufacturing?.print;
  const print = setting?.print || own ? { ...setting?.print, ...own } : undefined;
  const filament_settings = filamentSettings(setting);
  const printProfile = setup ? setting?.print_profile : undefined;
  const filament = setup ? filamentFor(setup, material) : undefined;
  const calibration = calibrationFor(machine, material);
  const off = calibration ? compensation(calibration) : undefined;
  // What the printer's slicer is: one number for holes and outsides, or one for each; whether it names bed plates.
  const core = coreOf(setup);
  const spec = slicerSpec(core);
  const two = spec?.compensation === 'two';
  const xy = off && !two ? xyCompensation(off) : undefined;
  const both = off && two ? twoCompensation(off) : undefined;
  const told: Compensation | undefined = xy?.xy_mm ? { xy_mm: xy.xy_mm } : both && (both.hole_mm || both.contour_mm) ? both : undefined;
  const plate = spec?.plates?.length ? machine.plate : undefined;
  const profiles = setup ? [core, plate ?? null, setup.printer, printProfile ?? setup.print, filament ?? null] : ['generic', machine.size, machine.nozzle_mm ?? null, machine.firmware ?? null, machine.start_gcode ?? null, machine.end_gcode ?? null, material ?? null];
  const key = JSON.stringify([def.solid?.derived?.hash ?? def.solid?.features ?? null, print ?? null, told ?? null, ...profiles, ...(filament_settings ? [filament_settings] : [])]);
  return { ...(filament ? { filament } : {}), ...(xy ? { xy } : {}), ...(both ? { both } : {}), ...(told ? { compensation: told } : {}), ...(plate ? { plate } : {}), ...(print ? { print } : {}), ...(filament_settings ? { filament_settings } : {}), ...(printProfile ? { printProfile } : {}), ...(setting ? { setting } : {}), key, ...(setup ? {} : { generic: true }) };
}
