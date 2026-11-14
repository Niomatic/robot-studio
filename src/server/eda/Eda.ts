import type { CircuitElement, DrcFinding, RouteRequest, RouteResult } from '@core/boardCircuit';
import { routeNative } from './freerouting/route';
import { loadEda } from './sidecar';

/**
 * What Robot Studio asks of its EDA core. Boards go in as a routing job or as
 * circuit-json (src/core/boardCircuit.ts); nothing outside this folder knows which
 * packages answer. KiCad/Freerouting route native copper; tscircuit supplies the
 * interchange checks and writers (see eda/package.json for that pinned set).
 */
export interface EdaApi {
  /** Headless native routing with a strict KiCad DRC gate; optional tools fail explicitly. */
  route(request: RouteRequest, options?: { toolsDir?: string }): Promise<RouteResult>;
  /** Design-rule check of the copper: clearances, shorts, overlaps. Positions are in circuit-json coordinates turned back to ours by the caller's board size. */
  check(circuit: CircuitElement[], size: { width: number; height: number }): Promise<DrcFinding[]>;
  /** Gerber X2 layers and an Excellon drill file, by file name. */
  gerbers(circuit: CircuitElement[]): Promise<Record<string, string>>;
  /** The board as a KiCad 9 `.kicad_pcb` file. */
  kicadPcb(circuit: CircuitElement[]): Promise<string>;
}

/** Findings about connections still open are left out: our own ratsnest reports those in plain words. So are style hints ("prefer 45°"), which are not errors. */
const OPEN_CONNECTION = /not_connected|unrouted/;
const IS_ERROR = /_error$/;

/** Their element names, as a person would say them. */
const plain = (message: string): string =>
  message
    .replace(/^PCB trace trace /, 'The trace ')
    .replace(/pcb_plated_hole|pcb_smtpad/g, 'pad')
    .replace(/pcb_via/g, 'via')
    .replace(/pcb_trace/g, 'trace')
    // Their coordinates (from the board centre, +Y up) are replaced by ours where the finding is listed.
    .replace(/ at \(-?[\d.]+, -?[\d.]+\)/, '');

type Point = { x: number; y: number };

export const localEda: EdaApi = {
  async route(request, options) {
    return routeNative(request, options?.toolsDir);
  },

  async check(circuit, size) {
    const { runAllRoutingChecks } = await loadEda();
    const found = await runAllRoutingChecks(circuit);
    return found
      .filter((e) => IS_ERROR.test(e.type) && !OPEN_CONNECTION.test(e.type))
      .map((e) => {
        const where = (e.center ?? e.pcb_center) as Point | undefined;
        return {
          kind: e.type.replace(/^pcb_/, '').replace(/_error$/, ''),
          message: plain(String(e.message ?? e.type)),
          ...(where ? { at: [+(where.x + size.width / 2).toFixed(2), +(size.height / 2 - where.y).toFixed(2)] as [number, number] } : {}),
        };
      });
  },

  async gerbers(circuit) {
    return (await loadEda()).convertCircuitJsonToGerberFiles(circuit);
  },

  async kicadPcb(circuit) {
    const { CircuitJsonToKicadPcbConverter } = await loadEda();
    const converter = new CircuitJsonToKicadPcbConverter(circuit);
    converter.runUntilFinished();
    return converter.getOutputString();
  },
};
