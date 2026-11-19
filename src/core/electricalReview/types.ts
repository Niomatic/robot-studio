import type { Finding, Rule } from '../rules';
import type { ModuleDef, ModuleLookup, Net, PartInstance, PinRef, Project } from '../types';

/** What a rule of the electrical review found (brief 196, B): the parts, pins ("PART.PIN") and nets it is about. */
export interface ElectricalIssue extends Finding {
  parts: string[];
  pins?: string[];
  nets?: string[];
}

/** A pin that gives a net its voltage: a regulator's output, a battery's terminal. */
export interface Source {
  pin: string;
  part: string;
  volts: number;
  /** The most it reaches: a battery fully charged; otherwise its voltage. */
  peak: number;
  /** The current it may give, in amps, as its module's data states it. */
  limitA?: number;
}

/** A supply input on a net, with the range its module accepts and the current its data states. */
export interface Load {
  pin: string;
  part: string;
  vmin?: number;
  vmax?: number;
  ratedA?: number;
  stallA?: number;
}

/** A net as the review knows it: ground, a supply rail, or a signal; its voltage and where that comes from. */
export interface NetFacts {
  net: Net;
  kind: 'ground' | 'rail' | 'signal';
  sources: Source[];
  loads: Load[];
  /** Its voltage: what its sources give, else what its name says (+3V3 is 3.3 V); 0 for ground; null when nothing says. */
  volts: number | null;
  peak: number | null;
  from: 'source' | 'name' | 'ground' | null;
}

/** What a part is to the review. A "board" is a bought module (it brings its own parts); a "chip" is soldered here bare. */
export type PartRole = 'resistor' | 'capacitor' | 'inductor' | 'chip' | 'board' | 'motor' | 'battery' | 'connector' | 'other';

/** The level a part's signal pins swing to, and whether its data states it or it is taken from the supply it is given. */
export interface Level { volts: number; from: 'stated' | 'supply' }

/** The design as every electrical rule reads it, worked out once. */
export interface ElectricalView {
  project: Project;
  lookup: ModuleLookup;
  nets: NetFacts[];
  netOf(ref: PinRef): NetFacts | undefined;
  part(id: string): PartInstance | undefined;
  def(id: string): ModuleDef | undefined;
  role(id: string): PartRole;
  level(id: string): Level | null;
}

/** One rule of the electrical review: a module of its own, listed in `ELECTRICAL_RULES`. */
export type ElectricalRule = Rule<ElectricalView, ElectricalIssue>;
