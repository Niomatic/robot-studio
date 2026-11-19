import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startServer, type StudioServer } from './http';

/**
 * An agent sets up a workshop through MCP alone (brief 207): a 3D printer with its real numbers, a first calibration, a
 * setting for each material it prints — temperatures, flow, fan and the structure its parts start from —, a laser with a
 * setting for each material and sheet, a mill and a lathe with their feeds; it chooses, changes and takes things away, and
 * the reference robot's printed parts are checked against the printer. With PrusaSlicer given (ROBOT_STUDIO_PRUSASLICER), a
 * part of the robot is sliced with the material's setting and the G-code holds it. A private server: nothing here touches
 * the running app or the person's workshop.
 */

let dataDir: string;
let server: StudioServer;
let client: Client;
const log: string[] = [];
const prusa = process.env.ROBOT_STUDIO_PRUSASLICER;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-workshop-'));
  server = await startServer({ dataDir, version: 'test', port: 0 });
  client = new Client({ name: 'agent', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
});
afterAll(async () => {
  if (process.env.ROBOT_STUDIO_AGENT_LOG) writeFileSync(process.env.ROBOT_STUDIO_AGENT_LOG, log.join('\n'));
  await client.close();
  await server.close();
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* Windows may hold the folder a moment */
  }
});

async function raw(name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text?: string }[] };
  const text = r.content.find((c) => c.type === 'text')?.text ?? '';
  log.push(`${r.isError ? 'ERR ' : 'ok  '}${name} ${JSON.stringify(args).slice(0, 200)}\n     -> ${text.slice(0, 500).replace(/\n/g, ' ')}`);
  return { error: r.isError ? text : null, text };
}
async function call(name: string, args: Record<string, unknown> = {}): Promise<any> {
  const r = await raw(name, args);
  if (r.error) throw new Error(`${name}: ${r.error}`);
  return JSON.parse(r.text);
}
const refused = async (name: string, args: Record<string, unknown>) => (await raw(name, args)).error ?? '';

it('lets an agent add, set up, configure and take away the machines of a workshop, material by material', async () => {
  await call('open_sample');
  // What each kind of machine holds for a material is told before anything is set.
  const empty = await call('get_workshop');
  expect(empty.machines).toEqual([]);
  expect(empty.kinds.printer.materialFields.map((f: any) => f.key)).toEqual(['nozzle_c', 'first_layer_c', 'bed_c', 'flow', 'fan_pct', 'max_flow_mm3s', 'retract_mm']);
  expect(empty.kinds.laser).toMatchObject({ byThickness: true, materialFields: expect.arrayContaining([{ key: 'air_assist', is: 'Air assist', onOff: true, what: expect.any(String) }]) });

  // A printer, with the numbers of its maker's specification (Original Prusa MK4S: 250 × 210 × 220 mm, 0.4 mm nozzle).
  const mk4s = await call('set_machine', { name: 'Prusa MK4S', kind: 'printer', model: 'Original Prusa MK4S', size: [250, 210, 220], nozzle_mm: 0.4, firmware: 'marlin', materials: ['PETG', 'PLA'], note: 'Build volume and nozzle from Prusa Research\'s specification of the MK4S.' });
  expect(mk4s).toMatchObject({ id: 'prusa-mk4s', kind: 'printer', size_mm: { 'Bed X': 250, 'Bed Y': 210, 'Height Z': 220 }, materials: ['PETG', 'PLA'], materialSettings: [] });
  // Its first calibration is the agent's own estimate.
  await call('set_machine_calibration', { machine: 'prusa-mk4s', material: 'PETG', source: 'estimated', holes: [{ nominal: 4, measured: 3.85 }, { nominal: 8, measured: 7.88 }], outsides: [{ nominal: 10, measured: 10.04 }], note: 'Typical of an MK4S in PETG: vertical holes 0.1–0.2 mm small.' });

  // A setting for each material it prints: what its slicer is told for every part of that material.
  const petg = await call('set_machine_material', { machine: 'prusa-mk4s', material: 'PETG', source: 'estimated', values: { nozzle_c: 240, first_layer_c: 230, bed_c: 85, flow: 0.97, fan_pct: 40, max_flow_mm3s: 8, retract_mm: 0.8 }, print: { walls: 3, infill: 0.3 }, note: 'Generic PETG on a smooth PEI sheet: the filament maker\'s range, the middle of it.' });
  expect(petg.says).toBe('PETG: 240 °C nozzle · 230 °C first layer · 85 °C bed · flow 0.97 · 40 % fan · 8 mm³/s max flow · 0.8 mm retraction · 3 walls · 30 % infill (estimated)');
  // TPU, which the robot's feet are printed in, is added by its setting: the printer is now set up for it too.
  const tpu = await call('set_machine_material', { machine: 'Prusa MK4S', material: 'TPU', source: 'estimated', values: { nozzle_c: 230, bed_c: 50, fan_pct: 50, max_flow_mm3s: 3.5, retract_mm: 0.5 }, print: { supports: 'none' } });
  expect(tpu.materials).toEqual(['PETG', 'PLA', 'TPU']);
  // What does not belong to a printer's setting, or is out of range, is refused with what would be right.
  expect(await refused('set_machine_material', { machine: 'prusa-mk4s', material: 'PLA', source: 'estimated', values: { power_pct: 80 } })).toMatch(/has no "power_pct": it holds nozzle_c \(°C\)/);
  expect(await refused('set_machine_material', { machine: 'prusa-mk4s', material: 'PLA', source: 'estimated', values: { nozzle_c: 900 } })).toMatch(/from 150 to 450 °C/);
  expect(await refused('set_machine_material', { machine: 'prusa-mk4s', material: 'PLA', thickness_mm: 3, source: 'estimated', values: { nozzle_c: 215 } })).toMatch(/thickness_mm belongs to a laser's or a mill's/);
  expect(await refused('set_machine_material', { machine: 'prusa-mk4s', material: 'PLA', source: 'estimated', values: {} })).toMatch(/says something/);
  expect(await refused('set_machine_material', { machine: 'prusa-mk4s', material: 'PLA', source: 'estimated', print: { down: '+z' }, values: { nozzle_c: 215 } })).toMatch(/Unrecognized key/);

  // A laser: a setting for each material and sheet — acrylic is cut differently at 3 mm and at 6 mm.
  await call('set_machine', { name: 'CO2 laser', kind: 'laser', model: 'K40-style 60 W CO2', size: [600, 400, 8], kerf_mm: 0.2, materials: ['Acrylic', 'Plywood'] });
  await call('set_machine_material', { machine: 'co2-laser', material: 'Acrylic', thickness_mm: 3, source: 'tested', values: { power_pct: 60, speed_mm_s: 15, passes: 1, kerf_mm: 0.16, air_assist: true } });
  await call('set_machine_material', { machine: 'co2-laser', material: 'Acrylic', thickness_mm: 6, source: 'estimated', values: { power_pct: 90, speed_mm_s: 6, passes: 2, air_assist: true } });
  expect(await refused('set_machine_material', { machine: 'co2-laser', material: 'Plywood', source: 'tested', values: { nozzle_c: 200 } })).toMatch(/has no "nozzle_c": it holds power_pct/);
  // A mill and a lathe, with their feeds and speeds for aluminium.
  await call('set_machine', { name: 'Desktop mill', kind: 'mill', size: [300, 200, 80], materials: ['Aluminium 6061'] });
  await call('set_machine_material', { machine: 'desktop-mill', material: 'Aluminium 6061', source: 'estimated', values: { tool_mm: 6, spindle_rpm: 12000, feed_mm_min: 800, plunge_mm_min: 200, stepdown_mm: 0.5, coolant: true } });
  await call('set_machine', { name: 'Bench lathe', kind: 'lathe', size: [180, 300], materials: ['Aluminium 6061'] });
  const lathe = await call('set_machine_material', { machine: 'bench-lathe', material: 'Aluminium 6061', source: 'estimated', values: { spindle_rpm: 1200, feed_mm_rev: 0.1, depth_mm: 0.5 } });
  expect(lathe.says).toBe('Aluminium 6061: 1200 rpm · 0.1 mm/rev feed · 0.5 mm depth of cut (estimated)');

  // Changed: a setting for the same material and thickness takes the place of the one there was.
  const tested = await call('set_machine_material', { machine: 'co2-laser', material: 'acrylic', thickness_mm: 3, source: 'tested', values: { power_pct: 55, speed_mm_s: 18, passes: 1, air_assist: true } });
  expect(tested.says).toBe('acrylic 3 mm: 55 % power · 18 mm/s · 1 pass · air assist (tested)');
  const workshop = await call('get_workshop');
  expect(workshop.machines.map((m: any) => m.id)).toEqual(['prusa-mk4s', 'co2-laser', 'desktop-mill', 'bench-lathe']);
  expect(workshop.machines[1].materialSettings.map((s: any) => s.says)).toEqual(['Acrylic 6 mm: 90 % power · 6 mm/s · 2 passes · air assist (estimated)', 'acrylic 3 mm: 55 % power · 18 mm/s · 1 pass · air assist (tested)']);
  // The robot's printed parts against the printer — and the settings their materials are made with.
  const printing = workshop.robot.find((r: any) => r.shop === '3d-print');
  expect(printing.machine).toBe('prusa-mk4s');
  expect(printing.parts.find((p: any) => p.module === 'hexapod.foot')).toMatchObject({ fits: 'yes' });
  expect(printing.parts.find((p: any) => p.module === 'hexapod.plate-top')).toMatchObject({ fits: 'no' });
  const plan = await call('get_build_plan');
  expect(plan.make.machines[0].materialSettings).toEqual([expect.stringMatching(/^PETG: 240 °C nozzle/), expect.stringMatching(/^TPU: 230 °C nozzle/)]);

  // Two printers: the robot's parts are made on the one chosen.
  await call('set_machine', { name: 'Spare MINI', kind: 'printer', model: 'Original Prusa MINI+', size: [180, 180, 180], nozzle_mm: 0.4, materials: ['PLA'] });
  expect((await call('choose_machine', { shop: '3d-print', machine: 'spare-mini' })).madeOn['3d-print']).toBe('spare-mini');
  expect((await call('choose_machine', { shop: '3d-print', machine: null })).madeOn['3d-print']).toBe('prusa-mk4s');

  // Taken away: one setting, then a machine.
  const left = await call('remove_machine_material', { machine: 'co2-laser', material: 'Acrylic', thickness_mm: 6 });
  expect(left.materialSettings.map((s: any) => s.thickness_mm)).toEqual([3]);
  expect(await refused('remove_machine_material', { machine: 'co2-laser', material: 'Acrylic', thickness_mm: 6 })).toMatch(/has no setting for Acrylic 6 mm. It has: acrylic 3 mm/);
  expect((await call('remove_machine', { machine: 'spare-mini' })).removed).toBe('spare-mini');
}, 120_000);

it.skipIf(!prusa)('slices a part of the robot with the setting of its material on the printer — with the printer\'s own profiles, chosen by the agent', async () => {
  // The profiles of its maker, as PrusaSlicer names them.
  const found = await call('list_slicer_profiles', { query: 'mk4s' });
  expect(found.models).toEqual(expect.arrayContaining([expect.objectContaining({ core: 'prusaslicer', vendor: 'PrusaResearch', model: 'MK4S' })]));
  const profiles = await call('list_slicer_profiles', { vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4', materials: ['PETG', 'TPU'] });
  const print = profiles.prints.find((p: string) => p.startsWith('0.20mm STRUCTURAL'));
  await call('set_machine', { id: 'prusa-mk4s', slicer: { vendor: 'PrusaResearch', model: 'MK4S', variant: '0.4', printer: profiles.printer, print, filaments: profiles.suggested } });
  // A print profile for a material is held to the printer's slicer.
  expect(await refused('set_machine_material', { machine: 'prusa-mk4s', material: 'TPU', source: 'estimated', values: { nozzle_c: 230 }, print_profile: 'No such profile' })).toMatch(/is not a print profile of "Original Prusa MK4S 0\.4 nozzle"/);
  // The foot, printed in TPU: its setting reaches the G-code.
  const sliced = await call('slice_part', { moduleId: 'hexapod.foot', machine: 'prusa-mk4s' });
  expect(sliced).toMatchObject({ machine: 'prusa-mk4s', material: 'TPU', profiles: { printer: 'Original Prusa MK4S 0.4 nozzle' } });
  const gcode = readFileSync(sliced.gcode, 'utf8');
  for (const line of ['; temperature = 230', '; bed_temperature = 50', '; max_fan_speed = 50', '; filament_max_volumetric_speed = 3.5', '; filament_retract_length = 0.5']) expect(gcode).toContain(line);
  // A changed setting makes the slice out of date.
  await call('set_machine_material', { machine: 'prusa-mk4s', material: 'TPU', source: 'tested', values: { nozzle_c: 235, bed_c: 50 } });
  expect((await call('get_slicer')).sliced.find((s: any) => s.module === 'hexapod.foot').upToDate).toBe(false);
}, 300_000);
