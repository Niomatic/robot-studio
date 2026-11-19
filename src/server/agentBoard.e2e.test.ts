import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startServer, type StudioServer } from './http';
import { locateKicad } from './kicad/locator';

/**
 * An agent designs a small board from nothing through MCP alone (brief 170): a part of its own in the project's library, standard
 * parts, the schematic, the PCB, its regions, holes and marking, the checks — and changes and takes things away again. It runs on
 * a private server; nothing here touches the running app or the person's projects.
 */

let dataDir: string;
let server: StudioServer;
let client: Client;
const log: string[] = [];

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-agent-'));
  server = await startServer({ dataDir, version: 'test', port: 0 });
  client = new Client({ name: 'agent', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
});
afterAll(async () => {
  if (process.env.ROBOT_STUDIO_AGENT_LOG) writeFileSync(process.env.ROBOT_STUDIO_AGENT_LOG, log.join('\n'));
  await client.close(); await server.close();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* Windows may hold the folder a moment */ }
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
const settle = async (job: string, poll: () => Promise<any>) => { for (let i = 0; i < 240; i++) { const state = await poll(); if (!['queued', 'running', 'pending'].includes(state.status ?? state.state)) return state; await new Promise((r) => setTimeout(r, 500)); } throw new Error(job + ' did not finish'); };

const SENSOR = {
  id: 'custom.lux-breakout', name: 'Lux sensor breakout', category: 'sensor', description: 'Four-pin I2C light sensor breakout, 2.54 mm header.', specs: { supply_V: '3.3' },
  geometry: { primitives: [{ shape: { type: 'box', size: [15, 12, 1.6] }, position: [0, 0, .8] }] },
  pins: [{ id: 'VCC', name: 'VCC', kind: 'power_in', pos: [-3.81, 0] }, { id: 'GND', name: 'GND', kind: 'ground', pos: [-1.27, 0] }, { id: 'SCL', name: 'SCL', kind: 'io', pos: [1.27, 0] }, { id: 'SDA', name: 'SDA', kind: 'io', pos: [3.81, 0] }],
  footprint: {
    width: 15, height: 12, name: 'Lux_Breakout',
    pads: ['VCC', 'GND', 'SCL', 'SDA'].map((pinId, i) => ({ number: String(i + 1), pinId, at: [-3.81 + i * 2.54, 0], size: [1.7, 1.7], drill: 1, shape: i ? 'circle' : 'rect' })),
    courtyard: [[-8, -6.5], [8, -6.5], [8, 6.5], [-8, 6.5]], silk: [[[-7.5, -6], [7.5, -6], [7.5, 6], [-7.5, 6], [-7.5, -6]]],
    silkMarks: [{ kind: 'fill', points: [[-3.81, -1.3], [-4.31, -2.1], [-3.31, -2.1]] }, { kind: 'text', text: 'LUX', at: [0, 3], size: 1 }],
    provenance: { manufacturer: 'Example', mpn: 'LUX-1', revision: 'A', url: 'https://example.com/lux' },
  },
};

it('lets an agent design a board end to end, edit it and take parts of it away again (brief 170)', async () => {
  await call('new_project', { name: 'Agent board' });

  // A tool refuses an argument it does not take, by its name — "name" is not connect_pins' "netName".
  expect((await raw('connect_pins', { pins: ['X.1'], name: 'GND' })).error).toMatch(/name/);

  // The project's own library: define, list, change field by field.
  expect(await call('define_module', { module: SENSOR })).toMatchObject({ id: SENSOR.id, replaced: false });
  expect((await call('list_project_modules', { scope: 'project' })).project).toEqual([expect.objectContaining({ id: SENSOR.id, pins: 4, usedBy: [], footprint: expect.objectContaining({ pads: 4, silk: 3 }) })]);
  await call('update_module', { moduleId: SENSOR.id, changes: { name: 'Lux sensor breakout v2', specs: { supply_V: '3.3', address: '0x23' } } });
  const updated = await call('get_module', { moduleId: SENSOR.id });
  expect(updated).toMatchObject({ name: 'Lux sensor breakout v2', specs: { address: '0x23' }, footprint: { silkMarks: SENSOR.footprint.silkMarks } });
  expect((await raw('update_module', { moduleId: 'std.r.0603.10k.1pct', changes: { name: 'x' } })).error).toMatch(/cannot be edited/);

  // Parts: standard ones by their choice, the sensor, a header from the catalogue.
  const r = (await call('standard_component', { family: 'resistor', package: '0603', value: '4k7', place: true })).part.id;
  const c = (await call('standard_component', { family: 'capacitor', package: '0603', value: '100n', voltage: 50, dielectric: 'X7R', place: true })).part.id;
  const s = (await call('add_part', { moduleId: SENSOR.id, boardId: 'PCB1' })).id;
  expect((await call('list_project_modules', { scope: 'project' })).project[0].usedBy).toEqual([s]);

  // The schematic: nets by name, a no-connect flag, a second page, a note; the main board when none is named.
  expect((await call('connect_pins', { pins: [`${s}.GND`, `${c}.2`], netName: 'GND' })).net).toBe('GND');
  expect((await call('connect_pins', { pins: [`${s}.VCC`, `${c}.1`, `${r}.1`], netName: '+3V3' })).net).toBe('+3V3');
  expect((await call('connect_pins', { pins: [`${s}.SDA`, `${r}.2`], netName: 'SDA' })).net).toBe('SDA');
  await call('mark_no_connect', { pins: [`${s}.SCL`] });
  const sheet = await call('get_schematic_sheet', {});
  // The passives are on the main board by default, the sensor because it was given it.
  expect(sheet.parts.map((part: any) => part.id ?? part.partId).sort()).toEqual([c, r, s].sort());
  const page = await call('create_schematic_sheet', { boardId: 'PCB1', name: 'Sensor' });
  await call('assign_to_schematic_sheet', { boardId: 'PCB1', sheetId: page.id ?? page.sheet?.id ?? page.sheetId, partIds: [s] });
  await call('set_schematic_note', { boardId: 'PCB1', sheetId: page.id ?? page.sheet?.id ?? page.sheetId, text: 'Lux sensor on I2C, 0x23', x: 0, y: -100 });

  // The PCB: size, placement on both sides, a pour by net name with an id made for it, holes for screws, a via, a test point, text.
  await call('set_pcb_board', { width: 50, height: 40 });
  await call('place_on_pcb', { partId: s, x: 30, y: 20 });
  await call('place_on_pcb', { partId: r, x: 14, y: 14 });
  await call('place_on_pcb', { partId: c, x: 14, y: 26, side: 'bottom' });
  await call('move_pcb_components', { placements: [{ partId: r, x: 15, y: 14 }] });
  // Aligned by their courtyards: a standard part and a part of the project's own module, found through the project.
  await call('place_on_pcb', { partId: r, x: 15, y: 16 });
  expect((await call('align_pcb_components', { ids: [r, s], how: 'top' })).moved).toEqual([r, s]);
  await call('place_on_pcb', { partId: r, x: 15, y: 14 });
  const pour = await call('set_pcb_zone', { zone: { name: 'GND bottom', netId: 'GND', layer: 'bottom', polygon: { outer: [[1, 1], [49, 1], [49, 39], [1, 39]], holes: [] } } });
  expect(JSON.stringify(pour)).toContain('Z1');
  const hole = await call('set_pcb_mounting_hole', { at: [4, 4], screw: 'M3' });
  expect(hole.hole).toMatchObject({ id: 'MH1', diameter: 3.4 });
  await call('set_pcb_mounting_hole', { at: [46, 36], screw: 'M3' });
  await call('set_pcb_mounting_hole', { id: 'MH2', at: [46, 4] });
  await call('remove_pcb_mounting_holes', { ids: ['MH2'] });
  expect((await call('get_pcb_configuration', {})).holes).toEqual([{ id: 'MH1', at: [4, 4], diameter: 3.4 }]);
  await call('add_pcb_via', { net: 'GND', at: [26, 34] });
  await call('add_pcb_test_point', { net: 'SDA', at: [40, 32] });
  await call('set_pcb_graphic', { graphic: { id: 'T1', layer: 'top-silk', kind: 'text', at: [25, 5], text: 'AGENT BOARD', height: 1.2, rotation: 0, width: .18 } });
  const board = await call('get_pcb', {});
  // The test point is a part of its own, on the board.
  expect(board.placements.map((p: any) => p.partId).sort()).toEqual([c, r, s, 'TP1'].sort());
  expect(board.unrouted.length).toBeGreaterThan(0);

  // Checks: the board's own, then KiCad's ERC and DRC where KiCad is installed — which find what is open, until it is routed.
  expect((await call('check_pcb', {})).ok).toBe(false);
  const kicad = await locateKicad();
  if (kicad.available && kicad.supported) {
    // One rule changed alone: the others stay as they are.
    const settings = await call('set_schematic_erc_settings', { severities: { pin_not_connected: 'warning' } });
    expect(settings.severities).toMatchObject({ pin_not_connected: 'warning', power_pin_not_driven: 'error' });
    const erc = await call('run_schematic_erc', {});
    expect(erc.checked).toBe(true);
    const drc = await call('run_pcb_drc', {});
    expect(drc.checked).toBe(true);
    expect(drc.violations.some((v: any) => v.rule === 'unconnected_items')).toBe(true);
    // Each violation names the board's own copper by id: the pads of an open connection here.
    expect(drc.violations.find((v: any) => v.rule === 'unconnected_items').copper.pads.length).toBeGreaterThan(0);
    expect((await call('get_pcb_drc', {})).errors).toBe(drc.errors);
    // Routed by the router (where Freerouting is installed), the pour rebuilt round it: the DRC has nothing open left.
    if (process.env.ROBOT_STUDIO_FREEROUTING_DIR) {
      let routed = await call('autoroute_pcb', {});
      for (let i = 0; routed.pending && i < 240; i++) { await new Promise((r) => setTimeout(r, 500)); const pcb = await call('get_pcb', {}); if (!pcb.unrouted.length && pcb.traces.length) routed = pcb; }
      const fill = await call('fill_pcb_zones', {});
      await settle('fill', () => call('get_pcb_zone_fill_job', { id: fill.id ?? fill.job?.id }));
      const clean = await call('run_pcb_drc', {});
      expect(clean.violations.filter((v: any) => v.rule === 'unconnected_items'), JSON.stringify(clean.violations.slice(0, 3))).toEqual([]);
    }
  }

  // Edits and taking away: a value swapped, a part off the board, a module in use refused, then removed with its part.
  await call('swap_part_module', { partId: r, moduleId: 'std.r.0603.10k.1pct' });
  await call('remove_from_pcb', { partId: c });
  expect((await raw('remove_module', { moduleId: SENSOR.id })).error).toMatch(/used by/);
  await call('remove_parts', { partIds: [s] });
  expect(await call('remove_module', { moduleId: SENSOR.id })).toMatchObject({ removed: SENSOR.id });
  expect((await call('list_project_modules', { scope: 'project' })).project).toEqual([]);
  await call('undo', {});
  expect((await call('list_project_modules', { scope: 'project' })).project).toHaveLength(1);
}, 600_000);
