import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { boardCircuit } from '@core/boardCircuit';
import type { ModuleLookup, Project, Vec2 } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import { loadEda } from '../eda/sidecar';
import { resolvePcbModel } from '../pcbModels';
import { configureNativeBoard, nativeDrcRules, nativeProject } from './board';
import { nativeFootprintBundle, writeFootprintBundle } from './footprintBundle';
import { locateKicad } from './locator';
import { processFailure, runKicad } from './process';
import { parseReport, type KicadFinding } from './report';
import { checkNativeRegions, fillNativeZones, keepoutsRestrictCopper, needsNativeFill, UNFILLED_ARTEFACTS } from '../zones/provider';

/** `refill: false` checks the board as it stands, its regions not filled again (brief 158). */
export interface NativeBoardDrcOptions { toolsDir?: string; signal?: AbortSignal; refill?: boolean }

/** Check the canonical copper and saved rules in private files, without baseline exclusions. */
export async function nativeBoardDrc(project: Project, lookup: ModuleLookup, eda: EdaApi, options: NativeBoardDrcOptions = {}): Promise<{ findings: KicadFinding[]; origin: Vec2 }> {
  if (needsNativeFill(project.pcb) && options.refill !== false) {
    const filled = await fillNativeZones(project, lookup, eda, options);
    return { findings: filled.findings, origin: filled.origin };
  }
  // Unfilled, a region matters to an edit only where it keeps copper out; the rest is checked without KiCad's Python.
  if (needsNativeFill(project.pcb) && keepoutsRestrictCopper(project.pcb)) return checkNativeRegions(project, lookup, eda, options);
  const cli = await locateKicad(options.toolsDir, options.signal);
  if (!cli.path || cli.version !== '10.0.8') throw new Error('Native PCB validation requires the pinned KiCad 10.0.8 CLI.');
  const folder = await mkdtemp(join(tmpdir(), 'robot-board-drc-'));
  try {
    options.signal?.throwIfAborted();
    const circuit = boardCircuit(project, lookup);
    const bundle = await nativeFootprintBundle(await configureNativeBoard(await eda.kicadPcb(circuit), project.pcb), project, lookup, resolvePcbModel);
    writeFootprintBundle(folder, bundle.files);
    await Promise.all([
      writeFile(join(folder, 'robot.kicad_pcb'), bundle.text),
      nativeProject(circuit, project.pcb, project.nets).then((text) => writeFile(join(folder, 'robot.kicad_pro'), text)),
      writeFile(join(folder, 'robot.kicad_dru'), nativeDrcRules(project.pcb, project.nets, circuit)),
    ]);
    const parser = await loadEda() as Awaited<ReturnType<typeof loadEda>> & { KicadPcb: { parse(text: string): { graphicLines: { layer?: { getString(): string }; start?: { x: number; y: number }; end?: { x: number; y: number } }[] }[] } };
    const points = parser.KicadPcb.parse(bundle.text)[0].graphicLines.filter((line) => line.layer?.getString().includes('Edge.Cuts')).flatMap((line) => [line.start, line.end]).filter((point) => !!point);
    const origin: Vec2 = [Math.min(...points.map((point) => point!.x)), Math.min(...points.map((point) => point!.y))];
    if (!origin.every(Number.isFinite)) throw new Error('The native board check lost the board outline datum.');
    const result = await runKicad(cli.path, ['pcb', 'drc', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', join(folder, 'drc.json'), join(folder, 'robot.kicad_pcb')], { timeoutMs: 120000, cwd: folder, signal: options.signal });
    if (![0, 5].includes(result.code ?? -1) || result.error || result.timedOut || result.cancelled) throw new Error(`Native board check failed: ${processFailure(result)}`);
    const report = parseReport(await readFile(join(folder, 'drc.json'), 'utf8'), 'drc', project);
    if (report.version !== '10.0.8') throw new Error('The native board check returned an unverified KiCad version.');
    if (result.code === 5 && !report.findings.length) throw new Error('Native board checking reported violations without rule findings.');
    // Without its pours KiCad cannot tell what they join: connections are the board's own connectivity's to judge then (brief 158).
    const unfilled = needsNativeFill(project.pcb) && options.refill === false;
    return { findings: unfilled ? report.findings.filter((finding) => !UNFILLED_ARTEFACTS.has(finding.code)) : report.findings, origin };
  } finally { await rm(folder, { recursive: true, force: true }); }
}
