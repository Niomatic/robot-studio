import { SHOPS, type Shop } from '../shops';
import { filamentFor, sliceOptions, xyCompensation, type XyCompensation } from '../slicing';
import type { ModuleDef } from '../types';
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
    });
  }
  return out;
}

/** The parts that fit no way round on the machine they are made on: what stops the making. */
export const tooBig = (machines: ShopMachine[]): { part: string; machine: string; text: string }[] => machines.flatMap((s) => s.parts.filter((p) => p.fit.fits === 'no').map((p) => ({ part: p.name, machine: s.machine!.name, text: p.fit.text! })));

/** What a printed part would be sliced with on a printer: its filament profile, the one number its calibration comes to, the options laid over the profiles — and all of it as one word. */
export interface SlicePlan {
  /** The filament profile of the part's material; absent while the printer names none for it. */
  filament?: string;
  xy?: XyCompensation;
  options: string[];
  /** Names the part as it is, its settings and the printer's setup: a slice made under another word is out of date. */
  key: string;
}

/** Undefined while the printer has no slicer profiles. */
export function slicePlan(def: Pick<ModuleDef, 'solid' | 'manufacturing'>, machine: Machine): SlicePlan | undefined {
  const setup = machine.slicer;
  if (!setup) return undefined;
  const material = def.manufacturing?.material;
  const filament = filamentFor(setup, material);
  const calibration = calibrationFor(machine, material);
  const xy = calibration ? xyCompensation(compensation(calibration)) : undefined;
  const options = sliceOptions(def.manufacturing?.print, xy?.xy_mm);
  const key = JSON.stringify([def.solid?.derived?.hash ?? def.solid?.features ?? null, def.manufacturing?.print?.down ?? '-z', options, setup.printer, setup.print, filament ?? null]);
  return { ...(filament ? { filament } : {}), ...(xy ? { xy } : {}), options, key };
}
