import { SHOPS, type Shop } from '../shops';
import { calibrationFor, fitOf, machineFor, machinesFor, type Calibration, type Fit, type Machine, type Workshop } from '../workshop';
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
      parts: machine ? groups.flatMap((g) => g.items).flatMap((i) => (i.size_mm ? [{ moduleId: i.moduleId, name: i.name, fit: fitOf(i.size_mm, machine) }] : [])) : [],
      // A machine that lists no material says nothing about materials: nothing is missing.
      unknownMaterials: machine && known.size ? materials.filter((m) => !known.has(m.toLowerCase())) : [],
      calibrations: machine ? materials.flatMap((m) => calibrationFor(machine, m) ?? []) : [],
    });
  }
  return out;
}

/** The parts that fit no way round on the machine they are made on: what stops the making. */
export const tooBig = (machines: ShopMachine[]): { part: string; machine: string; text: string }[] => machines.flatMap((s) => s.parts.filter((p) => p.fit.fits === 'no').map((p) => ({ part: p.name, machine: s.machine!.name, text: p.fit.text! })));
