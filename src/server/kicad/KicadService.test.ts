import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProjectStore } from '../store';
import { localEda } from '../eda/Eda';
import { KicadService } from './KicadService';
import { electricalFixture } from './fixture';
import { locateKicad } from './locator';
import { runKicad } from './process';

vi.mock('./locator', () => ({ locateKicad: vi.fn() }));
vi.mock('./process', () => ({ runKicad: vi.fn(), processFailure: (result: { stderr: string }) => result.stderr || 'KiCad process failed.' }));
afterEach(() => { vi.resetAllMocks(); });

function service() {
  const root = mkdtempSync(join(tmpdir(), 'robot-kicad-test-'));
  const store = new ProjectStore(root);
  store.project = electricalFixture();
  return { store, service: new KicadService(store, localEda, join(root, 'exports')) };
}

async function finish(service: KicadService, id: string) {
  await vi.waitFor(() => expect(service.job(id).status).not.toBe('running'), { timeout: 15000 });
  return service.job(id);
}

describe('KiCad service jobs', () => {
  it('reports and rejects an unverified attached-model native version before running a CLI export', async () => {
    vi.mocked(locateKicad).mockResolvedValue({ available: true, supported: true, path: 'kicad-cli', version: '9.0.5' });
    const t = service();
    t.store.project.customModules[0].footprint = { width: 5, height: 8, models: [{ assetId: 'kicad-pinsocket-1x05-p254-vertical', offset: [0, 0, 0], rotation: [0, 0, 0] }] };
    expect(await t.service.status()).toMatchObject({ available: true, supported: true, componentModels: { supported: false, verifiedVersion: '10.0.8' } });
    expect(await finish(t.service, t.service.startModel('glb').id)).toMatchObject({ status: 'failed', error: expect.stringContaining('verified with KiCad 10.0.8') });
    expect(runKicad).not.toHaveBeenCalled();
  });
  it('exports a structurally validated schematic even when KiCad is not installed', async () => {
    const t = service();
    const result = await t.service.exportSchematic();
    expect(readFileSync(result.path, 'utf8')).toContain('(lib_symbols');
    expect(result.stale).toBe(false);
    expect(locateKicad).not.toHaveBeenCalled();
  }, 30_000);

  it('exports the schematic in the formats asked for into a new folder of the destination, KiCad only when a format needs it', async () => {
    vi.mocked(locateKicad).mockResolvedValue({ available: false, supported: false, error: 'Install KiCad 9 or newer.' });
    const t = service();
    const destination = mkdtempSync(join(tmpdir(), 'robot-kicad-destination-'));
    expect(t.service.exportPlace()).toMatchObject({ chosen: false });
    expect(t.service.chooseExportFolder(destination)).toEqual({ folder: destination, chosen: true });
    const kicadOnly = await finish(t.service, t.service.startSchematicExport({ formats: ['kicad'] }).id);
    expect(kicadOnly).toMatchObject({ status: 'completed', kind: 'schematic', folder: join(destination, 'kicad-fixture-with-spaces-schematic'), result: { files: expect.arrayContaining(['kicad/robot.kicad_sch', 'kicad/robot.kicad_pro']) } });
    expect(locateKicad).not.toHaveBeenCalled();
    expect(t.service.wrote(kicadOnly.folder)).toBe(true);
    expect(t.service.wrote(destination)).toBe(false);
    // The next export takes a folder of its own; a PDF needs KiCad, and says so.
    const pdf = await finish(t.service, t.service.startSchematicExport({ formats: ['pdf'] }).id);
    expect(pdf).toMatchObject({ status: 'failed', folder: join(destination, 'kicad-fixture-with-spaces-schematic-2'), error: expect.stringContaining('Only the KiCad schematic can be exported without it') });
    expect(() => t.service.startSchematicExport({ formats: ['gerber'] })).toThrow(/Unknown export format/);
    expect(() => t.service.startSchematicExport({ formats: ['kicad'], folder: 'relative' })).toThrow(/full path/);
  }, 30_000);

  it('returns immediately then records an actionable missing-tool failure', async () => {
    vi.mocked(locateKicad).mockResolvedValue({ available: false, supported: false, error: 'Install KiCad 9 or newer.' });
    const t = service();
    const started = t.service.startCheck('drc');
    expect(started.status).toBe('running');
    expect(() => t.service.startCheck('erc')).toThrow('already running');
    expect(await finish(t.service, started.id)).toMatchObject({ status: 'failed', error: 'Install KiCad 9 or newer.' });
  });

  it('marks library edits stale even without a project revision change', async () => {
    vi.mocked(locateKicad).mockResolvedValue({ available: false, supported: false, error: 'Install KiCad.' });
    const t = service();
    const revision = t.store.rev;
    const job = t.service.startCheck('drc');
    const lookup = t.store.lookup;
    const id = t.store.project.parts[0].moduleId;
    const original = lookup(id)!;
    // A live shared-library refresh replaces a definition without a project command.
    Object.defineProperty(t.store, 'lookup', { get: () => (moduleId: string) => moduleId === id ? { ...original, name: 'Updated library part' } : lookup(moduleId) });
    expect(t.store.rev).toBe(revision);
    expect((await finish(t.service, job.id)).stale).toBe(true);
  });

  it('reads violation exit code 5, identifies stale results and does not overwrite the project', async () => {
    vi.mocked(locateKicad).mockResolvedValue({ available: true, supported: true, path: 'C:\\KiCad with spaces\\kicad-cli.exe', version: '9.0.5' });
    const t = service();
    vi.mocked(runKicad).mockImplementation(async (_file, args) => {
      const output = args[args.indexOf('--output') + 1];
      writeFileSync(output, JSON.stringify({ coordinate_units: 'mm', kicad_version: '9.0.5', violations: [], schematic_parity: [], unconnected_items: [{ type: 'unconnected_items', severity: 'error', description: `${t.store.project.parts[0].id} [SIGNAL]`, items: [] }] }));
      return { code: 5, stdout: '', stderr: '', timedOut: false, cancelled: false };
    });
    const before = JSON.stringify(t.store.project);
    const started = t.service.startCheck('drc');
    t.store.rev++;
    const done = await finish(t.service, started.id);
    expect(done).toMatchObject({ status: 'completed', stale: true, result: { ok: false, findings: [{ nets: [t.store.project.nets[0].id] }] } });
    expect(JSON.stringify(t.store.project)).toBe(before);
    expect(runKicad).toHaveBeenCalledWith('C:\\KiCad with spaces\\kicad-cli.exe', expect.arrayContaining(['--format', 'json']), expect.objectContaining({ cwd: started.folder }));
  }, 30_000);

  it('checks and exports fabrication with native KiCad commands', async () => {
    vi.mocked(locateKicad).mockResolvedValue({ available: true, supported: true, path: 'kicad-cli', version: '9.0.5' });
    vi.mocked(runKicad).mockImplementation(async (_file, args) => {
      const output = args[args.indexOf('--output') + 1];
      if (args[1] === 'drc') writeFileSync(output, JSON.stringify({ coordinate_units: 'mm', kicad_version: '9.0.5', violations: [], schematic_parity: [], unconnected_items: [] }));
      else if (args[1] === 'erc') writeFileSync(output, JSON.stringify({ coordinate_units: 'mm', kicad_version: '9.0.5', sheets: [] }));
      else if (args[2] === 'gerbers') { mkdirSync(output, { recursive: true }); writeFileSync(join(output, 'F_Cu.gbr'), 'G04 generated*'); }
      else if (args[2] === 'drill') { mkdirSync(output, { recursive: true }); writeFileSync(join(output, 'robot.drl'), 'M48'); }
      else if (args[2] === 'bom') writeFileSync(output, 'Refs,Value\nU1,header\n');
      else if (args[2] === 'pos') writeFileSync(output, 'Ref,PosX,PosY,Rot,Side\nU1,20,20,0,top\n');
      else if (args[2] === 'pdf') writeFileSync(output, '%PDF-1.7\n');
      // What a board house takes besides Gerbers (brief 158).
      else if (['odb', 'ipc2581', 'ipcd356', 'stats'].includes(args[2])) writeFileSync(output, args[2]);
      return { code: 0, stdout: '', stderr: '', timedOut: false, cancelled: false };
    });
    const t = service();
    const offboard = { ...structuredClone(t.store.project.parts[0]), id: 'U99' };
    t.store.project.parts.push(offboard);
    const done = await finish(t.service, t.service.startFabrication().id);
    expect(done).toMatchObject({ status: 'completed', result: { ok: false, unrouted: 0, readiness: { ready: false, checks: expect.arrayContaining([{ id: 'footprints', passed: false, message: expect.any(String) }]) } } });
    const schematic = (done.result as { schematic: string }).schematic;
    expect(readFileSync(schematic, 'utf8')).not.toContain('(property "Reference" "U99"');
    expect((done.result as { schematicPdf: string }).schematicPdf).toMatch(/system-schematic[\\/]robot\.pdf$/);
    expect(runKicad).toHaveBeenCalledWith('kicad-cli', ['sch', 'export', 'pdf', '--draw-hop-over', '--output', expect.stringMatching(/robot\.pdf$/), expect.stringMatching(/robot\.kicad_sch$/)], expect.anything());
    for (const format of ['odb', 'ipc2581', 'ipcd356', 'stats']) expect(runKicad).toHaveBeenCalledWith('kicad-cli', expect.arrayContaining(['pcb', 'export', format]), expect.anything());
    expect(runKicad).toHaveBeenCalledTimes(15);
  }, 30_000);

  it('cancels running work and permits a subsequent job', async () => {
    vi.mocked(locateKicad).mockImplementation(async (_tools, signal) => {
      if (signal?.aborted) throw new Error('cancelled');
      await new Promise<void>((resolve) => signal?.addEventListener('abort', () => resolve(), { once: true }));
      throw new Error('cancelled');
    });
    const t = service();
    const started = t.service.startCheck('drc');
    t.service.cancel(started.id);
    expect(await finish(t.service, started.id)).toMatchObject({ status: 'cancelled' });
    vi.mocked(locateKicad).mockResolvedValue({ available: false, supported: false, error: 'Install KiCad.' });
    expect(await finish(t.service, t.service.startCheck('drc').id)).toMatchObject({ status: 'failed' });
  });

  it('aborts active jobs when the owning server closes', async () => {
    vi.mocked(locateKicad).mockImplementation(async (_tools, signal) => {
      if (signal?.aborted) throw new Error('cancelled');
      await new Promise<void>((resolve) => signal?.addEventListener('abort', () => resolve(), { once: true }));
      throw new Error('cancelled');
    });
    const t = service();
    const started = t.service.startCheck('erc');
    t.service.close();
    expect(await finish(t.service, started.id)).toMatchObject({ status: 'cancelled' });
  });

  it('never certifies an invalid or contradictory native rule-check report', async () => {
    vi.mocked(locateKicad).mockResolvedValue({ available: true, supported: true, path: 'kicad-cli', version: '10.0.8' });
    const t = service();
    vi.mocked(runKicad).mockImplementationOnce(async (_file, args) => {
      writeFileSync(args[args.indexOf('--output') + 1], JSON.stringify({ coordinate_units: 'mm', kicad_version: '10.0.8', violations: [], schematic_parity: [], unconnected_items: [] }));
      return { code: 5, stdout: '', stderr: '', timedOut: false, cancelled: false };
    });
    expect(await finish(t.service, t.service.startCheck('drc').id)).toMatchObject({ status: 'failed', error: expect.stringContaining('could not be verified') });
    vi.mocked(runKicad).mockImplementationOnce(async (_file, args) => {
      writeFileSync(args[args.indexOf('--output') + 1], '{}');
      return { code: 0, stdout: '', stderr: '', timedOut: false, cancelled: false };
    });
    expect(await finish(t.service, t.service.startCheck('drc').id)).toMatchObject({ status: 'failed', error: expect.stringContaining('unsupported DRC report') });
  }, 30_000);
});
