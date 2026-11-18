import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { boardCircuit } from '@core/boardCircuit';
import type { StitchingJob } from '@core/pcbStitching';
import { attachPcbZoneFill, normalizePcbKeepout, normalizePcbZone, pcbZoneFillSource, type PcbZoneFill } from '@core/pcbZones';
import type { ModuleLookup, Project, Vec2 } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import { configureNativeBoard, nativeDrcRules, nativeProject } from '../kicad/board';
import { nativeFootprintBundle, writeFootprintBundle } from '../kicad/footprintBundle';
import { locateKicad, type KicadStatus } from '../kicad/locator';
import { processFailure, runKicad } from '../kicad/process';
import { parseReport, type KicadFinding } from '../kicad/report';
import { resolvePcbModel } from '../pcbModels';
import { zoneBridgeScript } from './bridgeScript';

export interface NativeZoneOptions { toolsDir?: string; signal?: AbortSignal }
export interface NativeZoneResult { fill: PcbZoneFill; boardText: string; origin: Vec2; findings: KicadFinding[] }
export interface ZoneEngineStatus extends KicadStatus { engine: 'kicad'; python?: string }
/** One stitching to place on the board's own fill: its net's pours on these layers, keeping this clearance. */
export type NativeStitchJob = StitchingJob;
/** `fill.source` is the board without the vias it placed; the caller gives the fill the source of the board with them. */
export interface NativeStitchResult extends NativeZoneResult { vias: Vec2[]; rejected: number }

/** The bundled pcbnew ABI and CLI must agree; runtime network downloads are never needed. */
export async function locateZoneEngine(options: NativeZoneOptions = {}): Promise<ZoneEngineStatus> {
  const cli = await locateKicad(options.toolsDir, options.signal);
  let executable = cli.path;
  if (executable && !existsSync(executable)) {
    const names = [executable, ...(process.platform === 'win32' && !executable.toLowerCase().endsWith('.exe') ? [executable + '.exe'] : [])];
    executable = (process.env.PATH ?? '').split(delimiter).flatMap((folder) => names.map((name) => join(folder, name))).find(existsSync);
  }
  const python = executable && join(dirname(executable), process.platform === 'win32' ? 'python.exe' : 'python3');
  if (!cli.available || cli.version !== '10.0.8' || !python || !existsSync(python)) return { ...cli, engine: 'kicad', supported: false, error: 'Native zone filling requires KiCad 10.0.8 with its matching bundled pcbnew Python runtime.' };
  const probe = await runKicad(python, ['-c', 'import pcbnew; print(pcbnew.GetBuildVersion())'], { timeoutMs: 10000, signal: options.signal });
  if (probe.code !== 0 || probe.error || probe.timedOut || probe.cancelled || probe.stdout.trim() !== '10.0.8') return { ...cli, engine: 'kicad', supported: false, error: `The matching KiCad pcbnew runtime could not run: ${processFailure(probe)}` };
  return { ...cli, path: executable, engine: 'kicad', python, supported: true };
}

/**
 * What KiCad says of connections on a board whose regions are not filled (brief 158): a pad, a via or a track joined only
 * through a pour looks unconnected or dangling. The board's own connectivity, which counts the last fill, judges those.
 */
export const UNFILLED_ARTEFACTS = new Set(['kicad.drc.unconnected_items', 'kicad.drc.via_dangling', 'kicad.drc.track_dangling']);

/** Whether this board's copper has to go through KiCad's filler: pours, keepouts or teardrops. */
export const needsNativeFill = (pcb: Project['pcb']): boolean => !!(pcb.zones?.length || pcb.keepouts?.length || pcb.teardrops);

/** Actual KiCad zone filling (with its teardrops) and DRC run against the same private physical source snapshot. */
export async function fillNativeZones(project: Project, lookup: ModuleLookup, eda: EdaApi, options: NativeZoneOptions = {}): Promise<NativeZoneResult> {
  return (await runNative(project, lookup, eda, options)).result!;
}

/** Whether a keepout keeps tracks, vias or pads out: only such a region changes what an edit of copper may do. */
export const keepoutsRestrictCopper = (pcb: Project['pcb']): boolean => !!pcb.keepouts?.some((keepout) => keepout.tracks || keepout.vias || keepout.pads);

/**
 * KiCad's DRC of the board with its regions and keepouts in place but not filled (brief 158): how an edit is checked
 * while the regions are rebuilt only when asked. KiCad sees no pour copper then, so what it says about connections
 * is left to the board's own connectivity, which counts the regions' last fill.
 */
export async function checkNativeRegions(project: Project, lookup: ModuleLookup, eda: EdaApi, options: NativeZoneOptions = {}): Promise<{ findings: KicadFinding[]; origin: Vec2 }> {
  const { checked } = await runNative(project, lookup, eda, options, undefined, true);
  return { findings: checked!.findings.filter((finding) => !UNFILLED_ARTEFACTS.has(finding.code)), origin: checked!.origin };
}

/**
 * Stitching on KiCad's own fill: vias are placed where the net has filled copper on every listed layer, KiCad
 * refills and checks the board, and every via its DRC names is taken out before the last fill.
 */
export async function stitchNativeVias(project: Project, lookup: ModuleLookup, eda: EdaApi, job: NativeStitchJob, options: NativeZoneOptions = {}): Promise<NativeStitchResult> {
  const { result, vias, rejected } = await runNative(project, lookup, eda, options, job);
  return { ...result!, vias: vias!, rejected: rejected! };
}

async function runNative(project: Project, lookup: ModuleLookup, eda: EdaApi, options: NativeZoneOptions, stitch?: NativeStitchJob, check = false): Promise<{ result?: NativeZoneResult; vias?: Vec2[]; rejected?: number; checked?: { findings: KicadFinding[]; origin: Vec2 } }> {
  const source = pcbZoneFillSource(project, lookup), pcb = project.pcb;
  const zones = (pcb.zones ?? []).map((zone) => normalizePcbZone(zone, pcb));
  const keepouts = (pcb.keepouts ?? []).map((keepout) => normalizePcbKeepout(keepout, pcb));
  const stitchVias = pcb.vias.filter((via) => via.stitch !== undefined).map(({ netId, at, drill, diameter }) => ({ netId, at, drill, diameter }));
  const engine = await locateZoneEngine(options);
  if (!engine.supported || !engine.path || !engine.python) throw new Error(engine.error ?? 'Native zone filling is unavailable.');
  const folder = await mkdtemp(join(tmpdir(), 'robot-zone-fill-'));
  // Stitching fills and checks the board up to four times.
  const deadline = Date.now() + (stitch ? 300000 : 120000);
  const invoke = async (file: string, args: string[], violations = false) => {
    options.signal?.throwIfAborted();
    if (Date.now() >= deadline) throw new Error(`Native zone filling exceeded its ${stitch ? 300 : 120} second limit.`);
    const result = await runKicad(file, args, { timeoutMs: deadline - Date.now(), cwd: folder, signal: options.signal });
    if (result.error || result.cancelled || result.timedOut || result.code !== 0 && !(violations && result.code === 5)) throw new Error(`Native zone filling failed: ${processFailure(result)}${result.timedOut ? ' Last native phase: ' + result.stderr.trim().split(/\r?\n/).at(-1) : ''}`);
    return result;
  };
  const readBounded = async (name: string, limit = 64 * 1024 * 1024) => {
    const path = join(folder, name);
    if ((await stat(path)).size > limit) throw new Error(`Native zone output ${name} exceeds its size limit.`);
    return readFile(path, 'utf8');
  };
  const bridge = (operation: string) => invoke(engine.python!, [join(folder, 'zone-bridge.py'), operation, folder]);
  const refill = async () => {
    const checked = await invoke(engine.path!, ['pcb', 'drc', '--refill-zones', '--save-board', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', join(folder, 'drc.json'), join(folder, 'robot.kicad_pcb')], true);
    const report = parseReport(await readBounded('drc.json', 16 * 1024 * 1024), 'drc', project);
    if (report.version !== '10.0.8' || checked.code === 5 && !report.findings.length) throw new Error('Native zone filling returned an unverifiable DRC report.');
    return report.findings;
  };
  try {
    options.signal?.throwIfAborted();
    const circuit = boardCircuit(project, lookup);
    const bundle = await nativeFootprintBundle(await configureNativeBoard(await eda.kicadPcb(circuit), pcb), project, lookup, resolvePcbModel);
    writeFootprintBundle(folder, bundle.files);
    await Promise.all([
      writeFile(join(folder, 'robot.kicad_pcb'), bundle.text),
      nativeProject(circuit, pcb, project.nets).then((text) => writeFile(join(folder, 'robot.kicad_pro'), text)),
      writeFile(join(folder, 'robot.kicad_dru'), nativeDrcRules(pcb, project.nets, circuit)),
      writeFile(join(folder, 'zone-bridge.py'), zoneBridgeScript),
      writeFile(join(folder, 'zones.json'), JSON.stringify({ source, sizeNm: [Math.round(pcb.width * 1e6), Math.round(pcb.height * 1e6)], nets: project.nets.map(({ id, name }) => ({ id, name })), zones, keepouts, stitchVias, ...(pcb.teardrops ? { teardrops: pcb.teardrops } : {}) })),
      ...(stitch ? [writeFile(join(folder, 'stitch.json'), JSON.stringify({ net: stitch.netName, layers: stitch.layers, clearance: stitch.clearance, ...stitch.stitching }))] : []),
    ]);
    await bridge('prepare');
    if (check) {
      const ran = await invoke(engine.path!, ['pcb', 'drc', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', join(folder, 'drc.json'), join(folder, 'robot.kicad_pcb')], true);
      const report = parseReport(await readBounded('drc.json', 16 * 1024 * 1024), 'drc', project);
      if (report.version !== '10.0.8' || ran.code === 5 && !report.findings.length) throw new Error('The native region check returned an unverifiable DRC report.');
      const origin = (JSON.parse(await readBounded('zones-map.json')) as { origin: number[] }).origin.map((value) => value / 1e6) as Vec2;
      if (origin.length !== 2 || !origin.every(Number.isFinite)) throw new Error('The native region check lost its board datum.');
      return { checked: { findings: report.findings, origin } };
    }
    let findings = await refill(), vias: Vec2[] | undefined, rejected = 0;
    // KiCad leaves out a teardrop where pad and track share a pour of their net, judged on the pour's fill: the
    // private board's first fill has none yet, so it is filled again, as the board KiCad's window holds is.
    if (pcb.teardrops && !stitch) findings = await refill();
    if (stitch) {
      await bridge('stitch');
      for (let round = 0; ; round++) {
        findings = await refill();
        const placed = JSON.parse(await readBounded('stitched.json')) as Record<string, Vec2>;
        const named = [...new Set(findings.flatMap((finding) => finding.items.map((item) => item.uuid)).filter((uuid) => uuid in placed))];
        if (!named.length) { vias = Object.values(placed); break; }
        if (round === 2) throw new Error(`KiCad still rejects ${named.length} stitching via(s) after removing the ones it named; widen the margin or the pitch.`);
        rejected += named.length;
        await writeFile(join(folder, 'unstitch.json'), JSON.stringify(named));
        await bridge('unstitch');
      }
    }
    await bridge('extract');
    const result = JSON.parse(await readBounded('filled-zones.json')) as { origin: Vec2; fill: PcbZoneFill };
    if (!Array.isArray(result.origin) || result.origin.length !== 2 || !result.origin.every(Number.isFinite)) throw new Error('Native filling lost its board datum.');
    if (!stitch) {
      const validated = structuredClone(project);
      attachPcbZoneFill(validated, lookup, result.fill, source);
      result.fill = validated.pcb.zoneFill!;
    }
    options.signal?.throwIfAborted();
    return { result: { fill: result.fill, origin: result.origin, findings, boardText: await readBounded('robot.kicad_pcb') }, vias, rejected };
  } finally { await rm(folder, { recursive: true, force: true }); }
}
