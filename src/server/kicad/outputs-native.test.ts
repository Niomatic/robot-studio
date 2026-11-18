import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { applyCommand } from '@core/commands';
import { ProjectStore } from '../store';
import { localEda } from '../eda/Eda';
import { KicadService } from './KicadService';
import { electricalFixture } from './fixture';
import { locateKicad } from './locator';

/** The names a zip's central directory lists: enough to see what the package holds without unpacking it. */
function zipNames(bytes: Buffer): string[] {
  const names: string[] = [];
  for (let at = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])), offset = bytes.readUInt32LE(at + 16), count = bytes.readUInt16LE(at + 10); count-- > 0;) {
    const length = bytes.readUInt16LE(offset + 28), extra = bytes.readUInt16LE(offset + 30), comment = bytes.readUInt16LE(offset + 32);
    names.push(bytes.toString('utf8', offset + 46, offset + 46 + length));
    offset += 46 + length + extra + comment;
  }
  return names;
}

it('native KiCad writes what a board house still asked for: ODB++, IPC-2581, IPC-D-356, a drill map, assembly drawings, statistics (brief 158)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-pcb-outputs-')), store = new ProjectStore(join(folder, 'data'));
  store.project = electricalFixture();
  // A test point on the signal (brief 159): the bare-board test reaches it through the IPC-D-356 netlist.
  store.project = applyCommand(store.project, { type: 'pcb.testpoint.add', net: 'SIGNAL', at: [30, 30] }, store.lookup).project;
  const service = new KicadService(store, localEda, join(folder, 'exports'));
  try {
    const job = service.startFabrication();
    await vi.waitFor(() => expect(service.job(job.id).status).not.toBe('running'), { timeout: 240_000, interval: 100 });
    const done = service.job(job.id);
    expect(done.status, done.error).toBe('completed');
    const zip = readFileSync((done.result as { zip: string }).zip), names = zipNames(zip);
    for (const name of ['odb/robot-odb.zip', 'ipc2581/robot.xml', 'netlist/robot.d356', 'assembly/assembly-top.pdf', 'assembly/assembly-bottom.pdf', 'review/copper-layers.pdf', 'stats.json', 'drill/drill-report.txt']) expect(names, name).toContain(name);
    expect(names.some((name) => /^drill\/.*-drl_map\.pdf$/.test(name))).toBe(true);
    const at = (name: string) => readFileSync(join(done.folder, name));
    expect(at('ipc2581/robot.xml').toString('utf8')).toMatch(/<IPC-2581[^>]*revision="C"/);
    expect(at('netlist/robot.d356').toString('ascii')).toMatch(/^P\s+JOB/m);
    expect(at('netlist/robot.d356').toString('ascii')).toMatch(/TP\d/);
    expect(at('odb/robot-odb.zip').subarray(0, 2).toString('ascii')).toBe('PK');
    for (const name of ['assembly/assembly-top.pdf', 'review/copper-layers.pdf']) expect(at(name).subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(JSON.parse(at('stats.json').toString('utf8'))).toBeTypeOf('object');
    expect(at('README.txt').toString('utf8')).toMatch(/ODB\+\+/);
  } finally { service.close(); }
}, 300_000);
