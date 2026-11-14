import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { boardCircuit, routeRequest, type DrcFinding, type RouteSummary } from '@core/boardCircuit';
import { boardBomCsv, boardPositionsCsv } from '@core/boardFiles';
import { ratsnest } from '@core/pcb';
import type { ModuleLookup, Project } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import type { ProjectStore } from '../store';
import { zipFiles } from './zip';

const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';

/**
 * The carrier board's heavy work, done by the EDA core: routing it, checking the copper
 * against the fabrication rules, and writing the files a board house builds from.
 */
export class BoardService {
  private checked: { key: string; findings: DrcFinding[] } | null = null;

  constructor(private store: ProjectStore, private eda: EdaApi, private exportsDir: string) {}

  /** Routes every connection of the board anew and stores the copper as one change (one undo). */
  async autoroute(origin: string): Promise<RouteSummary> {
    const { project, lookup } = this.store;
    const job = routeRequest(project, lookup);
    if (!job.nets.length) throw new Error('Nothing to route: no net has two or more pins on the board. Place the wired parts on the board first (autoplace_pcb).');
    const rev = this.store.rev;
    const routed = await this.eda.route(job);
    if (this.store.rev !== rev) throw new Error('The design changed while the board was being routed; nothing was stored. Route it again.');
    this.store.dispatch({ type: 'pcb.route.set', traces: routed.traces, vias: routed.vias }, origin);
    const unrouted = ratsnest(this.store.project, this.store.lookup).map((l) => ({ net: l.net, from: l.fromPad, to: l.toPad }));
    const problems = await this.check();
    return { nets: job.nets.length, traces: routed.traces.length, vias: routed.vias.length, ms: routed.ms, unrouted, problems, ok: !unrouted.length && !problems.length };
  }

  /** The design-rule check of the copper as it is now. The answer for an unchanged board is remembered. */
  async check(project: Project = this.store.project, lookup: ModuleLookup = this.store.lookup): Promise<DrcFinding[]> {
    if (!project.pcb.traces.length) return [];
    const circuit = boardCircuit(project, lookup);
    const key = JSON.stringify(circuit);
    if (this.checked?.key !== key) this.checked = { key, findings: await this.eda.check(circuit, project.pcb) };
    return this.checked.findings;
  }

  /** What a board house needs, in memory: Gerber layers and the drill file, the parts list and the positions — and what is wrong with them. */
  async fabricationFiles(): Promise<{ gerbers: Record<string, string>; tables: Record<string, string>; warnings: string[] }> {
    const { project, lookup } = this.store;
    if (!Object.keys(project.pcb.placements).length) throw new Error('There is nothing on the board yet. Place the parts first.');
    const gerbers = await this.eda.gerbers(boardCircuit(project, lookup));
    const tables = { 'bom.csv': boardBomCsv(project, lookup), 'positions.csv': boardPositionsCsv(project) };
    const open = ratsnest(project, lookup).length;
    const problems = await this.check();
    const warnings = [
      ...(open ? [`${open} connection(s) are not routed: the board would not work as it is.`] : []),
      ...(problems.length ? [`The design-rule check reports ${problems.length} problem(s); see run_checks.`] : []),
    ];
    return { gerbers, tables, warnings };
  }

  /** Writes what a board house needs: Gerber layers and the drill file (also zipped), the parts list and the positions. */
  async exportFabrication(): Promise<{ folder: string; zip: string; files: string[]; warnings: string[] }> {
    const { gerbers, tables, warnings } = await this.fabricationFiles();
    const name = slug(this.store.project.name);
    const folder = join(this.exportsDir, `${name}-board`);
    mkdirSync(folder, { recursive: true });
    for (const [file, text] of Object.entries({ ...gerbers, ...tables })) writeFileSync(join(folder, file), text, 'utf8');
    const zip = join(folder, `${name}-gerbers.zip`);
    writeFileSync(zip, zipFiles(gerbers));
    return { folder, zip, files: [...Object.keys(gerbers), ...Object.keys(tables)], warnings };
  }

  /** The board as the text of a KiCad file. */
  async kicadText(): Promise<string> {
    const { project, lookup } = this.store;
    return this.eda.kicadPcb(boardCircuit(project, lookup));
  }

  /** Writes the board as a KiCad file, for work beyond what Robot Studio does. */
  async exportKicad(): Promise<{ path: string }> {
    const path = join(this.exportsDir, `${slug(this.store.project.name)}.kicad_pcb`);
    writeFileSync(path, await this.kicadText(), 'utf8');
    return { path };
  }
}
