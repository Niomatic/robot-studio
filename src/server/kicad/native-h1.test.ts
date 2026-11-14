import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { localEda } from '../eda/Eda';
import { localKernel } from '../kernel/Kernel';
import { SampleService } from '../samples/SampleService';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { KicadService } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

it('native KiCad preserves every H1 net endpoint and reports actual ERC/DRC/fabrication results', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-native-h1-'));
  const store = new ProjectStore(join(folder, 'data'));
  const solids = new SolidService(store, localKernel, store.dataDir);
  store.project = await new SampleService(store, solids, localEda).buildHexapod();
  const service = new KicadService(store, localEda, join(folder, 'exports'));
  const exported = await service.exportSchematic();
  expect(store.project.boards?.find((board) => board.id === 'PCB1')?.sheets).toHaveLength(3);
  expect(readdirSync(dirname(exported.path)).filter((file) => file.endsWith('.kicad_sch')).sort()).toEqual(['pcb1_sch1.kicad_sch', 'pcb1_sch2.kicad_sch', 'pcb1_sch3.kicad_sch', 'robot.kicad_sch']);
  const netlist = join(folder, 'h1.net');
  const native = await runKicad(cli.path, ['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', netlist, exported.path], { timeoutMs: 120000 });
  expect(native.code, native.stderr).toBe(0);
  const xml = readFileSync(netlist, 'utf8');
  for (const net of store.project.nets) {
    const block = new RegExp(`<net\\b[^>]*\\bname="${escape(net.name)}"[^>]*>([\\s\\S]*?)<\\/net>`).exec(xml)?.[1];
    expect(block, `Native net ${net.name} is missing.`).toBeTruthy();
    const actual = [...block!.matchAll(/<node\b[^>]*\bref="([^"]+)"[^>]*\bpin="([^"]+)"/g)].map((match) => `${match[1]}.${match[2]}`).sort();
    const expected = net.nodes.map((node) => {
      const part = store.project.parts.find((part) => part.id === node.partId)!;
      return `${node.partId}.${store.lookup(part.moduleId)!.pins!.findIndex((pin) => pin.id === node.pinId) + 1}`;
    }).sort();
    expect(actual, `Native endpoints differ on ${net.name}.`).toEqual(expected);
  }
  const wait = async (id: string) => {
    await vi.waitFor(() => expect(service.job(id).status).not.toBe('running'), { timeout: 300000, interval: 100 });
    const job = service.job(id);
    expect(job.status, job.error).toBe('completed');
    return job;
  };
  try {
    const erc = await wait(service.startCheck('erc').id);
    const drc = await wait(service.startCheck('drc').id);
    const copperClearance = (drc.result as { findings: { code: string }[] }).findings.filter((finding) => finding.code === 'kicad.drc.clearance');
    expect(copperClearance).toEqual([]);
    const fabrication = await wait(service.startFabrication().id);
    const summary = { version: cli.version, netEndpointEquality: true, nets: store.project.nets.length, parts: store.project.parts.length, erc, drc, fabrication };
    writeFileSync(join(folder, 'validation.json'), JSON.stringify(summary, null, 2));
    const findings = (job: typeof erc) => (job.result as { findings: unknown[] }).findings.length;
    console.info(`KiCad H1 native evidence: ${folder}; ${store.project.nets.length} nets match exactly; ERC ${findings(erc)} findings; DRC ${findings(drc)} findings.`);
  } finally { service.close(); }
}, 600_000);
