import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { GAUGE, GAUGE_LENGTH, gaugeFeatures } from '@core/gauge';
import { MAX_MATERIAL_SETTINGS, normalizeMaterialSetting, sameSlot, slotText, type MaterialSetting } from '@core/materialSettings';
import type { Shop } from '@core/shops';
import { EMPTY_WORKSHOP, MACHINE_INFO, MAX_MACHINES, normalizeCalibration, normalizeMachine, normalizeWorkshop, type Calibration, type Machine, type Workshop } from '@core/workshop';
import type { KernelApi } from '../kernel/Kernel';

/**
 * The machines of this computer's workshop (brief 174): which printer, laser, mill and lathe the person has,
 * what each can hold, and how a printer's sizes really come out in a material. Kept in the data folder
 * (workshop.json) — not in a project: the robot is the same, the workshop differs. Emits "change". The state
 * is replaced, never edited in place, so whoever holds it can tell by identity that it changed.
 */
export class WorkshopService extends EventEmitter {
  private workshop: Workshop = EMPTY_WORKSHOP;
  private readonly file: string;

  constructor(dataDir: string, private readonly kernel: KernelApi, private readonly exportsDir: string) {
    super();
    this.file = join(dataDir, 'workshop.json');
    try {
      if (existsSync(this.file)) this.workshop = normalizeWorkshop(JSON.parse(readFileSync(this.file, 'utf8')));
    } catch {
      /* a file that cannot be read is an empty workshop; it is written again by the next change */
    }
  }

  get state(): Workshop {
    return this.workshop;
  }

  machine(ref: string): Machine {
    const found = this.workshop.machines.find((m) => m.id === ref) ?? this.workshop.machines.find((m) => m.name.toLowerCase() === ref.toLowerCase());
    if (!found) throw new Error(`There is no machine "${ref}" in this workshop. Machines: ${this.workshop.machines.map((m) => `${m.id} (${m.name})`).join(', ') || 'none yet — add one with set_machine'}.`);
    return found;
  }

  /** Adds a machine, or changes one: a field left out stays as it is. */
  setMachine(input: Record<string, unknown>): Machine {
    const existing = typeof input.id === 'string' ? this.workshop.machines.find((m) => m.id === input.id) : undefined;
    if (existing && input.kind !== undefined && input.kind !== existing.kind) throw new Error(`${existing.name} is a ${MACHINE_INFO[existing.kind].label.toLowerCase()}: a machine does not change its kind. Add the other as a machine of its own.`);
    const machine = normalizeMachine(input, existing);
    if (!existing && this.workshop.machines.some((m) => m.id === machine.id)) throw new Error(`A machine "${machine.id}" is there already: give this one another id, or change that one by its id.`);
    if (!existing && this.workshop.machines.length >= MAX_MACHINES) throw new Error(`A workshop holds at most ${MAX_MACHINES} machines.`);
    this.commit({ ...this.workshop, machines: existing ? this.workshop.machines.map((m) => (m === existing ? machine : m)) : [...this.workshop.machines, machine] });
    return machine;
  }

  removeMachine(ref: string): { removed: string; name: string } {
    const gone = this.machine(ref);
    const chosen = Object.fromEntries(Object.entries(this.workshop.chosen).filter(([, id]) => id !== gone.id)) as Workshop['chosen'];
    this.commit({ machines: this.workshop.machines.filter((m) => m !== gone), chosen });
    return { removed: gone.id, name: gone.name };
  }

  /** The machine a shop's parts are made on; null goes back to the first that serves the shop. */
  choose(shop: Shop, ref: string | null): Workshop {
    const chosen = { ...this.workshop.chosen };
    if (ref === null) delete chosen[shop];
    else {
      const machine = this.machine(ref);
      if (!MACHINE_INFO[machine.kind].shops.includes(shop)) throw new Error(`${machine.name} is a ${MACHINE_INFO[machine.kind].label.toLowerCase()}: it does not make the parts of "${shop}".`);
      chosen[shop] = machine.id;
    }
    this.commit({ ...this.workshop, chosen });
    return this.workshop;
  }

  /** A printer's calibration for one material: it takes the place of the one that was there for that material. */
  setCalibration(ref: string, input: Record<string, unknown>): { machine: Machine; calibration: Calibration } {
    const machine = this.machine(ref);
    if (machine.kind !== 'printer') throw new Error(`${machine.name} is a ${MACHINE_INFO[machine.kind].label.toLowerCase()}: only a 3D printer is calibrated by the gauge.`);
    const calibration = normalizeCalibration({ ...input, at: new Date().toISOString() });
    const others = machine.calibrations.filter((c) => c.material.toLowerCase() !== calibration.material.toLowerCase());
    // A material that is calibrated is one the printer is set up for.
    const materials = machine.materials.some((m) => m.toLowerCase() === calibration.material.toLowerCase()) ? machine.materials : [...machine.materials, calibration.material];
    const next = { ...machine, materials, calibrations: [...others, calibration] };
    this.commit({ ...this.workshop, machines: this.workshop.machines.map((m) => (m === machine ? next : m)) });
    return { machine: next, calibration };
  }

  removeCalibration(ref: string, material: string): Machine {
    const machine = this.machine(ref);
    const left = machine.calibrations.filter((c) => c.material.toLowerCase() !== material.toLowerCase());
    if (left.length === machine.calibrations.length) throw new Error(`${machine.name} has no calibration for "${material}".`);
    const next = { ...machine, calibrations: left };
    this.commit({ ...this.workshop, machines: this.workshop.machines.map((m) => (m === machine ? next : m)) });
    return next;
  }

  /** How a machine works one material (and thickness): it takes the place of the setting that was there for that material and thickness. */
  setMaterialSetting(ref: string, input: Record<string, unknown>): { machine: Machine; setting: MaterialSetting } {
    const machine = this.machine(ref);
    const setting = normalizeMaterialSetting({ ...input, at: new Date().toISOString() }, machine.kind);
    const others = (machine.materialSettings ?? []).filter((s) => !sameSlot(s, setting));
    if (others.length >= MAX_MATERIAL_SETTINGS) throw new Error(`A machine holds at most ${MAX_MATERIAL_SETTINGS} material settings.`);
    // A material with a setting is one the machine is set up for.
    const materials = machine.materials.some((m) => m.toLowerCase() === setting.material.toLowerCase()) ? machine.materials : [...machine.materials, setting.material];
    const next = { ...machine, materials, materialSettings: [...others, setting] };
    this.commit({ ...this.workshop, machines: this.workshop.machines.map((m) => (m === machine ? next : m)) });
    return { machine: next, setting };
  }

  removeMaterialSetting(ref: string, material: string, thickness_mm?: number): Machine {
    const machine = this.machine(ref);
    const slot = { material, ...(thickness_mm !== undefined ? { thickness_mm } : {}) };
    const left = (machine.materialSettings ?? []).filter((s) => !sameSlot(s, slot));
    if (left.length === (machine.materialSettings ?? []).length) throw new Error(`${machine.name} has no setting for ${slotText(slot)}. It has: ${(machine.materialSettings ?? []).map(slotText).join(', ') || 'none'}.`);
    const { materialSettings: _gone, ...rest } = machine;
    const next: Machine = left.length ? { ...rest, materialSettings: left } : rest;
    this.commit({ ...this.workshop, machines: this.workshop.machines.map((m) => (m === machine ? next : m)) });
    return next;
  }

  /** The calibration gauge as a binary STL, made by the CAD kernel from its feature list. */
  gauge(): Promise<Uint8Array> {
    return this.kernel.exportAs(gaugeFeatures(), {}, 'stl');
  }

  /** Writes the gauge to a file: where the person chose, or into the app's exports folder. */
  async writeGauge(path = join(this.exportsDir, 'calibration-gauge.stl')): Promise<{ path: string; bytes: number; size_mm: number[]; holes: readonly number[]; pegs: readonly number[] }> {
    const bytes = await this.gauge();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
    return { path, bytes: bytes.byteLength, size_mm: [GAUGE_LENGTH, GAUGE.width, GAUGE.thickness + GAUGE.pegHeight], holes: GAUGE.holes, pegs: GAUGE.pegs };
  }

  private commit(next: Workshop): void {
    this.workshop = next;
    mkdirSync(dirname(this.file), { recursive: true });
    // Whole, then renamed: a crash never leaves half a workshop.
    writeFileSync(`${this.file}.tmp`, JSON.stringify(next, null, 1));
    renameSync(`${this.file}.tmp`, this.file);
    this.emit('change');
  }
}
