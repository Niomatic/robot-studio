import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { pcbPads } from '@core/pcb';
import { routeRequest } from '@core/boardCircuit';
import { projectForBoard } from '@core/boards';
import { localEda } from '../eda/Eda';
import { locateAutorouter } from '../eda/freerouting/locator';
import { BoardService } from '../board/BoardService';
import { loadEda } from '../eda/sidecar';
import { localKernel } from '../kernel/Kernel';
import { SampleService } from '../samples/SampleService';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { KicadService, type KicadJob } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';

function extract(bytes: Buffer, folder: string): string[] {
  let at = 0;
  const names: string[] = [];
  while (bytes.readUInt32LE(at) === 0x04034b50) {
    const length = bytes.readUInt16LE(at + 26), packed = bytes.readUInt32LE(at + 18), extra = bytes.readUInt16LE(at + 28);
    const name = bytes.toString('utf8', at + 30, at + 30 + length), start = at + 30 + length + extra;
    expect(name).not.toMatch(/(^\/|\\|\.\.|:)/);
    expect(names).not.toContain(name);
    const content = inflateRawSync(bytes.subarray(start, start + packed));
    expect(content.length).toBe(bytes.readUInt32LE(at + 22));
    expect(crc32(content)).toBe(bytes.readUInt32LE(at + 14));
    const path = join(folder, ...name.split('/'));
    mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, content);
    names.push(name); at = start + packed;
  }
  expect(bytes.readUInt32LE(at)).toBe(0x02014b50);
  return names;
}

it('fresh exact H1 passes real native manufacturing/source/ERC/model and relocated-package gates', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path || cli.version !== '10.0.8') { context.skip(); return; }
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const evidence = resolve('.tools/verification/pcb-v2-native-h1');
  mkdirSync(evidence, { recursive: true });
  const folder = mkdtempSync(join(evidence, 'run-')), store = new ProjectStore(join(folder, 'data'));
  const service = new KicadService(store, localEda, join(folder, 'exports'));
  const results: Record<string, unknown> = { version: cli.version, folder };
  const save = () => writeFileSync(join(folder, 'validation.json'), JSON.stringify(results, null, 2));
  const finish = async (job: KicadJob) => {
    await vi.waitFor(() => expect(service.job(job.id).status).not.toBe('running'), { timeout: 300_000, interval: 200 });
    const done = service.job(job.id); results[job.kind + (job.format ?? '')] = done; save();
    expect(done.status, done.error).toBe('completed'); return done;
  };
  try {
    console.info(`H1 native evidence: ${folder}; building exact sample.`);
    store.project = await new SampleService(store, new SolidService(store, localKernel, store.dataDir), localEda).buildHexapod();
    // Reference copper makes first load portable; explicitly route the CURRENT
    // source request again so this gate exercises the production engine, not cache.
    const request = routeRequest(store.project, store.lookup, 'PCB1');
    expect(request.holes?.some((hole) => hole.partId)).toBe(true);
    results.dynamicRequest = request; save();
    const routing = await new BoardService(store, localEda, join(folder, 'exports')).autoroute('native-acceptance', 'PCB1');
    results.dynamicRouting = routing; save();
    expect(routing).toMatchObject({ ok: true, stale: false, unrouted: [], problems: [] });
    writeFileSync(join(folder, 'h1-source.rsproj'), JSON.stringify(store.project));
    const local = projectForBoard(store.project, 'PCB1');
    results.counts = { parts: store.project.parts.length, nets: store.project.nets.length, placed: Object.keys(local.pcb.placements).length, pads: pcbPads(local, store.lookup).length, traces: local.pcb.traces.length, vias: local.pcb.vias.length }; save();
    // Eight modules and four test pads (brief 160).
    expect(Object.keys(local.pcb.placements)).toHaveLength(12);
    expect(local.pcb.engineering).toBeDefined();
    console.info('H1 source built; checking fabrication.');
    const fabricated = await finish(service.startFabrication('PCB1'));
    const result = fabricated.result as { ok: boolean; zip: string; board: string; reportPath: string; ercPath: string; sourceErcPath: string; engineeringPath: string; readiness: { ready: boolean; processReady: boolean; electricalReady: boolean; hardwareValidated: boolean } };
    const reports = { drc: JSON.parse(readFileSync(result.reportPath, 'utf8')), carrierErc: JSON.parse(readFileSync(result.ercPath, 'utf8')), sourceErc: JSON.parse(readFileSync(result.sourceErcPath, 'utf8')), engineering: JSON.parse(readFileSync(result.engineeringPath, 'utf8')) };
    results.reports = reports; save();
    console.info(`H1 reports: DRC${reports.drc.violations.length}/unrouted${reports.drc.unconnected_items.length}/parity${reports.drc.schematic_parity.length}; engineering ${reports.engineering.summary?.failed} failed.`);
    const step = await finish(service.startModel('step', 'PCB1'));
    const glb = await finish(service.startModel('glb', 'PCB1'));
    const stepBytes = readFileSync((step.result as { path: string }).path);
    expect(stepBytes.toString('utf8')).toContain('MANIFOLD_SOLID_BREP');
    const glbBytes = readFileSync((glb.result as { path: string }).path), gltf = JSON.parse(glbBytes.toString('utf8', 20, 20 + glbBytes.readUInt32LE(12)));
    // A test pad is the board's own copper (brief 159): it has no body for the model to carry.
    const bodies = Object.keys(local.pcb.placements).filter((id) => !store.lookup(store.project.parts.find((part) => part.id === id)!.moduleId)?.boardLand);
    expect(bodies).toHaveLength(8);
    for (const id of bodies) expect(gltf.nodes.some((node: { name?: string }) => node.name === id), `Native model missing ${id}`).toBe(true);
    const relocated = join(folder, 'relocated package with spaces');
    const entries = extract(readFileSync(result.zip), relocated);
    for (const file of ['fp-lib-table', 'sym-lib-table', 'RobotStudio.kicad_sym', 'assembly.txt', 'symbol-notices.txt', 'asset-notices.txt', 'engineering.json', 'pin-policy.json', 'system-schematic/robot.kicad_sch']) expect(entries).toContain(file);
    expect(entries.filter((name) => /^3dmodels\/.*\.step$/.test(name)).length).toBeGreaterThan(6);
    expect(readFileSync(join(relocated, 'assembly.txt'), 'utf8')).toContain('4 A');
    expect(readFileSync(join(relocated, 'assembly.txt'), 'utf8')).toContain('1715721');
    expect(readFileSync(join(relocated, 'robot.kicad_pcb'), 'utf8')).not.toMatch(/KICAD\d_3DMODEL_DIR|D:\\Robot-Studio/);
    const movedReport = join(relocated, 'relocated-drc.json');
    const moved = await runKicad(cli.path, ['pcb', 'drc', '--schematic-parity', '--severity-all', '--format', 'json', '--units', 'mm', '--exit-code-violations', '--output', movedReport, join(relocated, 'robot.kicad_pcb')], { timeoutMs: 120_000, cwd: relocated });
    results.relocation = { files: entries, code: moved.code, stderr: moved.stderr, report: JSON.parse(readFileSync(movedReport, 'utf8')) }; save();
    const eda = await loadEda() as unknown as { KicadPcb: { parse(text: string): { footprints: { properties: { key: string; value: string }[]; fpPads: { number: string; net?: { name: string } }[] }[] }[] } };
    const board = eda.KicadPcb.parse(readFileSync(result.board, 'utf8'))[0];
    const endpoints = board.footprints.flatMap((fp) => fp.fpPads.map((pad) => ({ ref: fp.properties.find((p) => p.key === 'Reference')?.value, number: pad.number, net: pad.net?.name })));
    for (const net of local.nets) expect(endpoints.filter((pad) => pad.net === net.name).map((pad) => `${pad.ref}.${pad.number}`).sort(), net.name).toEqual(pcbPads(local, store.lookup).filter((pad) => pad.netId === net.id).map((pad) => `${pad.partId}.${pad.number}`).sort());
    expect(reports.drc.violations).toEqual([]); expect(reports.drc.unconnected_items).toEqual([]); expect(reports.drc.schematic_parity).toEqual([]);
    expect(reports.carrierErc.sheets.flatMap((sheet: { violations: unknown[] }) => sheet.violations)).toEqual([]);
    expect(reports.sourceErc.sheets.flatMap((sheet: { violations: unknown[] }) => sheet.violations)).toEqual([]);
    expect(reports.engineering.ok).toBe(true);
    expect(result.readiness).toMatchObject({ ready: true, processReady: true, electricalReady: true, hardwareValidated: false });
    expect(result.ok).toBe(true); expect(moved.code, moved.stderr).toBe(0);
    console.info(`H1 native acceptance passed: ${folder}`);
  } catch (error) { results.failure = error instanceof Error ? error.stack : String(error); save(); throw error; }
  finally { service.close(); }
}, 600_000);
