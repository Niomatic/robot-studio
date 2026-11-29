import { isInside } from './assembly';
import { groupIssues } from './groups';
import { motionIssues } from './motionChecks';
import { boardIssues } from './boardChecks';
import { boardRobotIssues } from './boardModule';
import { computeIssues } from './computeBudget';
import { codegenIssues } from './codegen/checks';
import { aiModelIssues } from './ai/checks';
import { drawingIssues } from './drawing/checks';
import { driveBaseIssues } from './drivebaseChecks';
import { actuatorIssues } from './actuatorChecks';
import { makingIssues } from './making';
import { processIssues } from './processChecks';
import type { BomLine, Issue, ModuleLookup, PinDef, Project } from './types';
import { wireIssues } from './wires';

const order = { error: 0, warning: 1, info: 2 } as const;

/**
 * Design rule checks that need no geometry kernel: supplies, grounds, net conflicts, mate
 * fits, the PCB, motions. Parts occupying the same space are found by the server's interference
 * analysis on the real solids (src/server/diagnostics), not here.
 */
export function runChecks(project: Project, lookup: ModuleLookup): Issue[] {
  const issues: Issue[] = [];
  const pinOf = (partId: string, pinId: string): PinDef | undefined => {
    const part = project.parts.find((p) => p.id === partId);
    return part ? lookup(part.moduleId)?.pins?.find((x) => x.id === pinId) : undefined;
  };
  const connected = new Set(project.nets.flatMap((n) => n.nodes.map((nd) => `${nd.partId}.${nd.pinId}`)));

  // ── unknown modules
  for (const part of project.parts) {
    if (!lookup(part.moduleId)) {
      issues.push({ severity: 'error', code: 'module.missing', message: `${part.id} uses module "${part.moduleId}", which is not in the catalog.`, parts: [part.id] });
    }
  }

  // ── nets
  for (const net of project.nets) {
    const sources: { ref: string; v: number }[] = [];
    const sinks: { ref: string; pin: PinDef }[] = [];
    for (const nd of net.nodes) {
      const pin = pinOf(nd.partId, nd.pinId);
      if (!pin) continue;
      const ref = `${nd.partId}.${nd.pinId}`;
      if (pin.kind === 'power_out' && pin.voltage !== undefined) sources.push({ ref, v: pin.voltage });
      if (pin.kind === 'power_in') sinks.push({ ref, pin });
    }
    const parts = [...new Set(net.nodes.map((nd) => nd.partId))];
    if (sources.length > 1) {
      const same = sources.every((s) => s.v === sources[0].v);
      issues.push({
        severity: same ? 'warning' : 'error',
        code: 'net.multiple_sources',
        message: `Net ${net.name} is driven by ${sources.length} supplies (${sources.map((s) => `${s.ref} ${s.v} V`).join(', ')}). ${same ? 'Paralleled regulators can fight each other.' : 'Different voltages are shorted together.'}`,
        net: net.name,
        parts,
      });
    }
    if (sources.length) {
      const v = sources[0].v;
      for (const s of sinks) {
        const { vmin, vmax } = s.pin;
        if (vmax !== undefined && v > vmax + 1e-6) {
          issues.push({ severity: 'error', code: 'net.overvoltage', message: `${s.ref} accepts at most ${vmax} V but net ${net.name} carries ${v} V.`, net: net.name, parts: [s.ref.split('.')[0]] });
        } else if (vmin !== undefined && v < vmin - 1e-6) {
          issues.push({ severity: 'warning', code: 'net.undervoltage', message: `${s.ref} needs at least ${vmin} V but net ${net.name} carries ${v} V.`, net: net.name, parts: [s.ref.split('.')[0]] });
        }
      }
    } else if (sinks.length) {
      issues.push({ severity: 'warning', code: 'net.no_source', message: `Net ${net.name} feeds ${sinks.map((s) => s.ref).join(', ')} but has no supply connected.`, net: net.name, parts });
    }
    const outputs = net.nodes.filter((nd) => pinOf(nd.partId, nd.pinId)?.kind === 'output');
    if (outputs.length > 1) {
      issues.push({ severity: 'warning', code: 'net.output_conflict', message: `Net ${net.name} joins ${outputs.length} outputs (${outputs.map((o) => `${o.partId}.${o.pinId}`).join(', ')}).`, net: net.name, parts });
    }
  }

  // ── per-part power and ground
  for (const part of project.parts) {
    const def = lookup(part.moduleId);
    if (!def?.pins?.length) continue;
    const anyWired = def.pins.some((x) => connected.has(`${part.id}.${x.id}`));
    // A pin flagged "not connected" was left open on purpose: it is not asked for.
    const open = new Set(part.schematic?.noConnect ?? []);
    const powerIn = def.pins.filter((x) => x.kind === 'power_in' && !open.has(x.id));
    const grounds = def.pins.filter((x) => x.kind === 'ground' && !open.has(x.id));
    if (powerIn.length && !powerIn.some((x) => connected.has(`${part.id}.${x.id}`))) {
      const controller = !!def.programmable;
      if (anyWired || !controller) {
        issues.push({
          severity: controller ? 'info' : 'warning',
          code: 'part.unpowered',
          message: controller
            ? `${part.id} (${def.name}) has no supply pin wired — fine if it is powered over USB.`
            : `${part.id} (${def.name}) has no supply connected (${powerIn.map((x) => x.id).join(' / ')}).`,
          parts: [part.id],
        });
      }
    }
    if (anyWired && grounds.length && !grounds.some((x) => connected.has(`${part.id}.${x.id}`))) {
      issues.push({ severity: 'warning', code: 'part.no_ground', message: `${part.id} (${def.name}) is wired but its ground is not connected.`, parts: [part.id] });
    }
    if (def.programmable && !project.firmware.some((f) => f.partId === part.id)) {
      issues.push({ severity: 'info', code: 'firmware.missing', message: `${part.id} (${def.name}) has no firmware files.`, parts: [part.id] });
    }
  }

  // ── mates: fit
  for (const m of project.mates) {
    const a = project.parts.find((p) => p.id === m.a.partId);
    const b = project.parts.find((p) => p.id === m.b.partId);
    const pa = a && lookup(a.moduleId)?.ports?.find((x) => x.id === m.a.portId);
    const pb = b && lookup(b.moduleId)?.ports?.find((x) => x.id === m.b.portId);
    if (!pa || !pb) continue;
    const kinds = [pa.kind, pb.kind].sort().join('+');
    if ((kinds === 'bore+shaft' || kinds === 'hole+shaft') && pa.diameter !== undefined && pb.diameter !== undefined && Math.abs(pa.diameter - pb.diameter) > 0.05) {
      const shaft = pa.kind === 'shaft' ? pa.diameter : pb.diameter;
      const bore = pa.kind === 'shaft' ? pb.diameter : pa.diameter;
      // A bore is a fit; a hole is a clearance hole, and a screw is meant to be loose in it.
      if (kinds === 'hole+shaft' && shaft < bore) continue;
      // So is a washer's bore on its screw: its standard gives it clearance (ISO 7089: Ø3.2 for M3).
      if (shaft < bore && lookup((pa.kind === 'shaft' ? b : a).moduleId)?.category === 'fastener') continue;
      issues.push({
        severity: shaft > bore ? 'error' : 'warning',
        code: 'mate.fit',
        message: `Mate ${m.id}: Ø${shaft} mm shaft in a Ø${bore} mm ${kinds.startsWith('bore') ? 'bore' : 'hole'} (${m.a.partId}.${m.a.portId} ↔ ${m.b.partId}.${m.b.portId}) — ${shaft > bore ? 'it does not fit' : 'loose fit'}.`,
        parts: [m.a.partId, m.b.partId],
      });
    }
  }

  issues.push(...boardIssues(project, lookup));

  issues.push(...motionIssues(project, lookup));
  issues.push(...groupIssues(project, lookup));
  issues.push(...wireIssues(project, lookup));
  issues.push(...drawingIssues(project, lookup));
  issues.push(...makingIssues(project, lookup));
  // What a part asks of its shop that the shop cannot do (brief 174).
  issues.push(...processIssues(project, lookup));
  issues.push(...boardRobotIssues(project));
  // What a computer is asked to carry against what its maker says it can (brief 217, L1).
  issues.push(...computeIssues(project, lookup));
  issues.push(...codegenIssues(project, lookup));
  issues.push(...driveBaseIssues(project, lookup));
  issues.push(...actuatorIssues(project, lookup));
  issues.push(...aiModelIssues(project));

  return issues.sort((a, b) => order[a.severity] - order[b.severity]);
}

/**
 * Bill of materials: standard parts to buy and custom parts to make.
 * `assemblyId` limits it to one sub-assembly and everything nested in it.
 */
export function buildBom(project: Project, lookup: ModuleLookup, assemblyId: string | null = null): BomLine[] {
  const lines = new Map<string, BomLine>();
  for (const part of project.parts) {
    if (!isInside(project, part, assemblyId)) continue;
    const def = lookup(part.moduleId);
    // A test pad is copper of the board: made with it, not bought (brief 159).
    if (def?.boardLand) continue;
    const line = lines.get(part.moduleId);
    if (line) {
      line.quantity++;
      line.refs.push(part.id);
    } else {
      lines.set(part.moduleId, {
        moduleId: part.moduleId,
        name: def?.name ?? part.moduleId,
        category: def?.category ?? 'custom',
        quantity: 1,
        refs: [part.id],
        ...(def?.mass_g !== undefined ? { mass_g: def.mass_g } : {}),
        sourcing: def?.manufacturing ? 'make' : 'buy',
        ...(def?.manufacturing ? { manufacturing: def.manufacturing } : {}),
      });
    }
  }
  return [...lines.values()].sort((a, b) => a.sourcing.localeCompare(b.sourcing) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

export function totalMass(lines: BomLine[]): number {
  return Math.round(lines.reduce((s, l) => s + (l.mass_g ?? 0) * l.quantity, 0) * 10) / 10;
}
