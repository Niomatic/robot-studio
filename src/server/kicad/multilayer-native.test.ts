import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { boardCircuit, routeRequest } from '@core/boardCircuit';
import { ProjectStore } from '../store';
import { localEda } from '../eda/Eda';
import { KicadService } from './KicadService';
import { electricalFixture, fixtureLookup } from './fixture';
import { locateKicad } from './locator';

function readZip(bytes: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    expect(bytes.readUInt16LE(offset + 8)).toBe(8);
    const packed = bytes.readUInt32LE(offset + 18), size = bytes.readUInt32LE(offset + 22);
    const nameLength = bytes.readUInt16LE(offset + 26), extraLength = bytes.readUInt16LE(offset + 28);
    const name = bytes.toString('utf8', offset + 30, offset + 30 + nameLength);
    expect(name).not.toMatch(/(^\/|\\|\.\.|:)/);
    const start = offset + 30 + nameLength + extraLength;
    const content = inflateRawSync(bytes.subarray(start, start + packed));
    expect(content.length).toBe(size);
    expect(crc32(content)).toBe(bytes.readUInt32LE(offset + 14));
    expect(files.has(name)).toBe(false); files.set(name, content);
    offset = start + packed;
  }
  expect(bytes.readUInt32LE(offset)).toBe(0x02014b50);
  expect(bytes.readUInt32LE(bytes.length - 22)).toBe(0x06054b50);
  expect(bytes.readUInt16LE(bytes.length - 12)).toBe(files.size);
  return files;
}

it('native KiCad validates a six-layer stack, plots inner copper/NPTH and exports real STEP and GLB', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-pcb-six-layer with spaces-'));
  const store = new ProjectStore(join(folder, 'data'));
  store.project = electricalFixture();
  store.project.pcb.stackup = { copperLayers: 6, thickness: 1.2, copperThickness: 0.035, solderMaskColor: 'blue' };
  store.project.pcb.holes = [{ id: 'H1', at: [70, 40], diameter: 3.2 }];
  store.project.pcb.traces[0].layer = 'inner4';
  const before = JSON.stringify(store.project);
  const service = new KicadService(store, localEda, join(folder, 'exports'));
  const finish = async (id: string) => {
    await vi.waitFor(() => expect(service.job(id).status).not.toBe('running'), { timeout: 120_000, interval: 100 });
    const result = service.job(id);
    expect(result.status, result.error).toBe('completed');
    return result;
  };
  try {
    const fabrication = await finish(service.startFabrication().id);
    const files = fabrication.result as { zip: string; gerbers: string[]; drills: string[]; positions: string; findings: { code: string }[] };
    expect(files.gerbers.filter((path) => /(?:F|B|In\d)_Cu\.gbr$/.test(path))).toHaveLength(6);
    expect(files.drills.some((path) => /NPTH/i.test(path))).toBe(true);
    expect(readFileSync(files.positions, 'utf8')).toContain('U1');
    expect(JSON.stringify(files.findings)).not.toMatch(/invalid_outline|unconnected_items|board_stackup|malformed/);
    const archive = readZip(readFileSync(files.zip));
    for (const name of ['bom.csv', 'positions.csv', 'stackup.json', 'robot.kicad_pcb', 'robot.kicad_pro', 'drc.json', 'source.json', 'README.txt']) expect(archive.has(name)).toBe(true);
    expect([...archive.keys()].filter((name) => /^gerbers\/.*(?:F|B|In\d)_Cu\.gbr$/.test(name))).toHaveLength(6);
    expect([...archive.keys()].some((name) => /^drill\/.*NPTH.*\.drl$/.test(name))).toBe(true);
    expect([...archive.keys()].some((name) => name.startsWith('schematic/'))).toBe(false);
    for (const [name, content] of archive) expect(content.equals(readFileSync(join(fabrication.folder, ...name.split('/'))))).toBe(true);
    expect(JSON.parse(archive.get('source.json')!.toString())).toMatchObject({ ...fabrication.source, jobId: fabrication.id });
    expect(JSON.parse(archive.get('stackup.json')!.toString()).stackup.copperLayers).toBe(6);
    expect(archive.get('README.txt')!.toString()).toContain('requires review');
    const step = await finish(service.startModel('step').id);
    const stepText = readFileSync((step.result as { path: string }).path, 'utf8');
    expect(stepText).toContain('MANIFOLD_SOLID_BREP');
    const glb = await finish(service.startModel('glb').id);
    const bytes = readFileSync((glb.result as { path: string }).path);
    expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
    const jsonLength = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
    expect(gltf.meshes.length).toBeGreaterThan(0);
    expect(gltf.accessors.some((a: { type: string; min?: number[]; max?: number[] }) => a.type === 'VEC3' && a.min && a.max && a.max.some((v, i) => v > a.min![i]))).toBe(true);
    expect(service.job(glb.id).source.boardId).toBe('PCB1');
    expect(JSON.stringify(store.project)).toBe(before);
    console.info(`Native six-layer artifacts: ${folder}`);
  } finally { service.close(); }
}, 300_000);

it('native DRC uses the smaller nominal width as its floor and still rejects genuinely thin copper', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported) { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-pcb-native-rules-')));
  store.project = electricalFixture();
  store.project.customModules[0].pins![0].kind = 'power_in';
  store.project.pcb.rules = { signalWidth: 1, powerWidth: 0.6 };
  store.project.pcb.traces[0].width = 0.6;
  const lookup = fixtureLookup(store.project);
  expect(routeRequest(store.project, lookup).nets[0].width).toBe(0.6);
  expect(boardCircuit(store.project, lookup).find((element) => element.type === 'pcb_board')?.min_trace_width).toBe(0.6);
  const service = new KicadService(store, localEda, join(store.dataDir, 'exports'));
  try {
    for (const [width, violation] of [[0.6, false], [0.5, true]] as const) {
      store.project.pcb.traces[0].width = width;
      const job = service.startCheck('drc');
      await vi.waitFor(() => expect(service.job(job.id).status).not.toBe('running'), { timeout: 60_000, interval: 100 });
      const done = service.job(job.id);
      expect(done.status, done.error).toBe('completed');
      const report = JSON.parse(readFileSync(join(done.folder, 'drc.json'), 'utf8'));
      expect(report.violations.some((finding: { type: string }) => finding.type === 'track_width')).toBe(violation);
      if (violation) expect(done.result).toMatchObject({ ok: false });
    }
  } finally { service.close(); }
}, 120_000);
