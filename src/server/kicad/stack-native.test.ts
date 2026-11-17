import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import type { Project } from '@core/types';
import { ProjectStore } from '../store';
import { localEda } from '../eda/Eda';
import { KicadService } from './KicadService';
import { electricalFixture } from './fixture';
import { locateKicad } from './locator';

/** A board's stack as KiCad 10 builds it (brief 156): its copper, its dielectrics, each side's mask and ink, and only the layers it has plotted. */
async function fabricate(project: Project, name: string) {
  const folder = mkdtempSync(join(tmpdir(), `robot-pcb-stack-${name}-`)), store = new ProjectStore(join(folder, 'data'));
  store.project = project;
  const service = new KicadService(store, localEda, join(folder, 'exports'));
  try {
    const job = service.startFabrication();
    await vi.waitFor(() => expect(service.job(job.id).status).not.toBe('running'), { timeout: 180_000, interval: 100 });
    const done = service.job(job.id);
    expect(done.status, done.error).toBe('completed');
    const result = done.result as { gerbers: string[]; findings: { code: string; message?: string }[] };
    return { gerbers: result.gerbers.map((path) => path.replace(/^.*[\\/]/, '')), findings: result.findings, board: readFileSync(join(done.folder, 'robot.kicad_pcb'), 'utf8') };
  } finally { service.close(); }
}

it('native KiCad builds a ten-layer stack with its own dielectrics, planes and a mask colour for each side', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported) { context.skip(); return; }
  const project = electricalFixture();
  project.pcb.stackup = {
    copperLayers: 10, thickness: 1.95, copperThickness: .035, solderMaskColor: 'black',
    copper: Array.from({ length: 10 }, (_, i) => ({ thickness: i === 0 || i === 9 ? .035 : .0175, use: i === 1 || i === 8 ? 'plane' as const : 'signal' as const })),
    dielectrics: Array.from({ length: 9 }, (_, i) => ({ thickness: .2, kind: i % 2 ? 'core' as const : 'prepreg' as const, material: i === 0 ? 'RO4350B' : 'FR4', ...(i === 0 ? { epsilon: 3.66, lossTangent: .0037 } : {}) })),
    masks: { top: { color: 'black', thickness: .01 }, bottom: { color: 'red', thickness: .015 } },
    silkscreen: { top: 'yellow', bottom: null },
  };
  project.pcb.traces[0].layer = 'inner8';
  const { gerbers, findings, board } = await fabricate(project, 'ten');
  expect(gerbers.filter((name) => /(?:F|B|In\d)_Cu\.gbr$/.test(name))).toHaveLength(10);
  expect(gerbers.some((name) => /In8_Cu/.test(name))).toBe(true);
  expect(gerbers.some((name) => /F_Mask/.test(name)) && gerbers.some((name) => /B_Mask/.test(name))).toBe(true);
  expect(gerbers.some((name) => /F_Silkscreen/.test(name))).toBe(true);
  expect(gerbers.some((name) => /B_Silkscreen/.test(name))).toBe(false);
  expect(JSON.stringify(findings)).not.toMatch(/board_stackup|invalid_outline|malformed/);
  expect(board).toContain('(layer "In8.Cu"');
  expect(board).toMatch(/\(color "Red"\)/);
  expect(board).toMatch(/\(color "Black"\)/);
  expect(board).toMatch(/\(color "Yellow"\)/);
  expect(board).toContain('(material "RO4350B")');
}, 300_000);

it('native KiCad makes a single-sided board: one copper layer plotted, mask and ink on the sides that have them', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported) { context.skip(); return; }
  const project = electricalFixture();
  project.pcb.stackup = { copperLayers: 1, thickness: 1.6, copperThickness: .035, solderMaskColor: 'green', side: 'bottom' };
  project.pcb.traces[0].layer = 'bottom';
  const { gerbers, findings } = await fabricate(project, 'single');
  expect(gerbers.filter((name) => /(?:F|B|In\d)_Cu\.gbr$/.test(name))).toEqual([expect.stringMatching(/B_Cu\.gbr$/)]);
  expect(gerbers.some((name) => /F_Mask/.test(name))).toBe(false);
  expect(gerbers.some((name) => /B_Mask/.test(name))).toBe(true);
  expect(gerbers.some((name) => /F_Silkscreen/.test(name))).toBe(true);
  expect(gerbers.some((name) => /B_Silkscreen/.test(name))).toBe(false);
  expect(JSON.stringify(findings)).not.toMatch(/board_stackup|invalid_outline|malformed/);
}, 300_000);
