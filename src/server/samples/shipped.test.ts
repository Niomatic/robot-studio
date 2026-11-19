import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { electricalRole } from '@core/electricalRole';
import { MANIFEST_NAME, type Manifest } from '@core/package';
import { schematicPicture } from '@core/schematic';
import { sheetNets, sheetSymbols } from '@core/schematicDrawing';
import type { WireSegment } from '@core/schematicRouting';
import { projectForSchematicScope } from '@core/schematicScope';
import { HEXAPOD, hexapodFiles } from '@core/samples/hexapod';
import { stitchingVias } from '@core/pcbStitching';
import { h1Stitching, h1Teardrops } from '@core/samples/hexapod/pcbFinishing';
import { h1ReferenceZoneFill } from '@core/samples/hexapod/pcbZonesReference';
import { currentPcbZoneFill } from '@core/pcbZones';
import { normalizePcbGraphic, pcbGraphicBox } from '@core/pcbGraphics';
import { pcbPads } from '@core/pcb';
import { pointInPcbPolygon } from '@core/pcbZoneGeometry';
import { h1PcbMarkings } from '@core/samples/hexapod/pcbMarkings';
import { localEda } from '../eda/Eda';
import { localKernel } from '../kernel/Kernel';
import { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { SampleService } from './SampleService';
import { fabricationDrawing, isGeneratedDrawing } from '@core/pcbDrawing';

/**
 * The sample the app opens is a package in `samples/` — data, not code. It is written from
 * the robot's code by `npm run samples` (this file, told to write); run as a test, this
 * file says when the two have drifted apart.
 */

const shipped = join(process.cwd(), 'samples', HEXAPOD.id);
const writing = !!process.env.ROBOT_STUDIO_WRITE_SAMPLES;
/** A sample has one identity, however often it is written. */
const FIXED = '2026-11-14T00:00:00.000Z';
const BOARD = 'electrical/pcb/board.json';

let dataDir: string;
let store: ProjectStore;
let built: string;

const files = (dir: string, under = ''): string[] =>
  readdirSync(join(dir, under), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(dir, `${under}${e.name}/`) : [`${under}${e.name}`])).sort();

/** The copper is the autorouter's answer, which is only promised to be good, not to be the same on every machine. */
const board = (dir: string) => ({ ...JSON.parse(readFileSync(join(dir, BOARD), 'utf8')).pcb, traces: null, vias: null });
const manifest = (dir: string): Manifest => {
  const m: Manifest = JSON.parse(readFileSync(join(dir, MANIFEST_NAME), 'utf8'));
  return { ...m, files: m.files.map((f) => (f.path === BOARD ? { ...f, summary: '' } : f)) };
};

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-samples-'));
  store = new ProjectStore(dataDir);
  const samples = new SampleService(store, new SolidService(store, localKernel, dataDir), localEda);
  const project = await samples.buildHexapod();
  // The files of its extensions are written beside the project: the project only names them.
  store.adopt({ ...project, id: `sample-${HEXAPOD.id}`, createdAt: FIXED, updatedAt: FIXED }, 'test', hexapodFiles());
  built = store.folderPath;
  if (writing) {
    rmSync(shipped, { recursive: true, force: true });
    cpSync(built, shipped, { recursive: true });
    console.log(`wrote ${files(shipped).length} files to ${shipped}`);
  }
}, 240_000);

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe('the shipped hexapod', () => {
  it('ships checked native ground/power pours, mounting keepouts and free placements', () => {
    const { project, lookup } = store;
    expect(project.pcb.units).toBe('mm');
    expect(project.pcb.zones?.map((zone) => project.nets.find((net) => net.id === zone.netId)?.name).sort()).toEqual(['+3V3', 'GND', 'GND']);
    // Ground poured on both sides and stitched by KiCad-checked vias; KiCad's teardrops on the signal joints.
    const ground = project.nets.find((net) => net.name === 'GND')!.id;
    expect(project.pcb.stitching).toEqual([h1Stitching(project)]);
    expect(stitchingVias(project.pcb, 'SGND').length).toBeGreaterThan(20);
    expect(stitchingVias(project.pcb, 'SGND').every((via) => via.netId === ground)).toBe(true);
    expect(project.pcb.teardrops).toEqual(h1Teardrops());
    expect(project.pcb.zoneFill!.teardrops?.length).toBeGreaterThan(0);
    expect(project.pcb.zoneFill!.teardrops!.some((entry) => entry.netId === ground)).toBe(false);
    expect(project.pcb.keepouts).toHaveLength(4);
    // Its components are free to move (brief 184): the board's lock starts open.
    expect(Object.values(project.pcb.placements).some((placement) => placement.locked)).toBe(false);
    expect(currentPcbZoneFill(project, lookup)).not.toBeNull();
    expect(h1ReferenceZoneFill(project, lookup)).toEqual(project.pcb.zoneFill);
    expect(project.pcb.zoneFill!.zones.every((zone) => zone.polygons.length > 0)).toBe(true);
    expect(project.pcb.netClasses?.classes.map((entry) => entry.id)).toEqual(['POWER', 'CONTROL']);
    expect(project.pcb.netClasses?.assignments.length).toBeGreaterThan(4);
    for (const name of ['GND', '+3V3', '+5V', 'VBAT']) {
      const netId = project.nets.find((net) => net.name === name)!.id;
      expect(project.pcb.netClasses?.assignments.find((entry) => entry.netId === netId)?.classId, name).toBe('POWER');
    }
  });
  it('is marked for its builder, and bares only ground where its mask is open (brief 155)', () => {
    const { project, lookup } = store;
    expect(project.pcb.graphics!.filter((graphic) => !isGeneratedDrawing(graphic.id))).toEqual(h1PcbMarkings(project, lookup).map((graphic) => normalizePcbGraphic(graphic, project.pcb)));
    // Its fabrication drawing: the outline dimensioned and the notes of the routed, stitched board (brief 159).
    expect(project.pcb.graphics!.filter((graphic) => isGeneratedDrawing(graphic.id))).toEqual(fabricationDrawing(project, lookup));
    expect(project.pcb.graphics!.find((graphic) => graphic.id === 'DIM_BOARD_W')).toMatchObject({ kind: 'dimension', from: [0, 0], to: [project.pcb.width, 0] });
    expect(project.pcb.graphics!.filter((graphic) => graphic.kind === 'text').map((graphic) => graphic.kind === 'text' && graphic.text)).toEqual(expect.arrayContaining(['HEXAPOD H1 · CONTROLLER CARRIER', 'BATT 2S', '+', '-', 'GND']));
    const opening = project.pcb.graphics!.find((graphic) => graphic.layer === 'bottom-mask')!, [x0, y0, x1, y1] = pcbGraphicBox(opening);
    const ground = project.nets.find((net) => net.name === 'GND')!.id, fill = project.pcb.zoneFill!.zones.find((zone) => zone.layer === 'bottom' && zone.netId === ground)!;
    // Every point of the opening is on the bottom ground pour, and no pad of another net comes within a millimetre of it.
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      const at: [number, number] = [x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * j / 8];
      expect(fill.polygons.some((polygon) => pointInPcbPolygon(at, polygon)), `bare copper at ${at}`).toBe(true);
    }
    expect(pcbPads(project, lookup).filter((pad) => pad.netId !== ground && pad.x > x0 - 2 && pad.x < x1 + 2 && pad.y > y0 - 2 && pad.y < y1 + 2)).toEqual([]);
  });
  it('is the robot its code builds — run "npm run samples" after changing it', () => {
    expect(existsSync(join(shipped, MANIFEST_NAME)), `${shipped} is missing: run "npm run samples"`).toBe(true);
    expect(files(shipped)).toEqual(files(built));
    expect(manifest(shipped)).toEqual(manifest(built));
    expect(board(shipped)).toEqual(board(built));
    for (const file of files(built)) {
      if (file === BOARD || file === MANIFEST_NAME) continue;
      expect(readFileSync(join(shipped, file), 'utf8') === readFileSync(join(built, file), 'utf8'), `${file} differs from what the code builds: run "npm run samples"`).toBe(true);
    }
  });

  it('opens from its package as a project of its own, the same robot', async () => {
    const samples = new SampleService(store, new SolidService(store, localKernel, dataDir), localEda);
    expect(samples.list()).toContainEqual({ id: HEXAPOD.id, name: HEXAPOD.name, description: HEXAPOD.description });
    const generated = store.project;
    const opened = await samples.open(HEXAPOD.id, 'test');
    expect(opened.parts).toBe(generated.parts.length);
    expect(store.folderPath.startsWith(store.projectsDir)).toBe(true);
    // The copy has the files its extensions name: they are not in the project, so they are copied beside it.
    for (const [path, text] of Object.entries(hexapodFiles())) expect(readFileSync(join(store.folderPath, path), 'utf8'), path).toBe(text);
    expect(store.project.id).not.toBe(generated.id);
    // Everything but its identity and its copper is what the code builds.
    const same = ({ id: _id, createdAt: _c, updatedAt: _u, pcb, ...rest }: typeof generated) => ({ ...rest, pcb: { ...pcb, traces: null, vias: null } });
    // As JSON tells it: a file does not keep the sign of a zero.
    expect(same(store.project)).toEqual(JSON.parse(JSON.stringify(same(generated))));
    expect(store.project.pcb.traces.length).toBeGreaterThan(0);
    // The sample itself was not touched by being opened.
    expect(JSON.parse(readFileSync(join(shipped, MANIFEST_NAME), 'utf8')).project.id).toBe(`sample-${HEXAPOD.id}`);
  });

  it('shows its schematic as an agent should draw one: a picture on every unit, the computers\' page wired by hand', () => {
    const { project, lookup } = store;
    // Every board and every bought unit with its own box carries a picture; servos and the battery keep their drawings.
    expect(project.boards?.[0]?.appearance?.imageDataUrl).toMatch(/^data:image\/webp;base64,/);
    const units = project.parts.filter((part) => ['module', 'component'].includes(electricalRole(lookup(part.moduleId)) ?? '') && !lookup(part.moduleId)!.schematicSymbol);
    expect(units.map((part) => part.id).sort()).toEqual(['ANT1', 'DRV1', 'DRV2', 'J1', 'PS1', 'PS2', 'PS3', 'S2', 'U1', 'U2']);
    for (const part of units) expect(schematicPicture(project, lookup, part), part.id).toBeDefined();
    const symbols = sheetSymbols(projectForSchematicScope(project, lookup, { kind: 'board', boardId: 'PCB1', sheetId: 'SCH1' }), lookup, false, null);
    const nets = sheetNets(project, lookup, symbols);
    const net = (name: string) => nets.find((view) => view.net.name === name)!;
    for (const name of ['PI_TO_ESP', 'ESP_TO_PI', 'IMU_INT']) expect(net(name), name).toMatchObject({ drawn: true, labelled: false, labelEnds: [] });
    expect(net('PI_TO_ESP').hops).toHaveLength(1);
    // No drawn wire runs through a symbol.
    const through = ([a, b]: WireSegment, s: (typeof symbols)[number]) => {
      const [x0, y0, x1, y1] = [s.x + s.layout.body.x0, s.y + s.layout.body.y0, s.x + s.layout.body.x1, s.y + s.layout.body.y1];
      return a.x === b.x ? a.x > x0 && a.x < x1 && Math.max(a.y, b.y) > y0 && Math.min(a.y, b.y) < y1 : a.y > y0 && a.y < y1 && Math.max(a.x, b.x) > x0 && Math.min(a.x, b.x) < x1;
    };
    for (const view of nets) for (const segment of view.segments) expect(symbols.some((s) => through(segment, s)), view.net.name).toBe(false);
  });
});
