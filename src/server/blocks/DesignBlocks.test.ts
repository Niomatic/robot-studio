import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { sheetFindings } from '@core/schematicConnect';
import { sheetNets, sheetSymbols } from '@core/schematicDrawing';
import { projectForSchematicSheet } from '@core/schematicSheets';
import { localEda } from '../eda/Eda';
import { SampleService } from '../samples/SampleService';
import type { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { DesignBlocks, placeDesignBlock, saveDesignBlock } from './DesignBlocks';

it('keeps the hexapod\'s computers as a block on this computer and places them in a new project with the same connections (brief 166, S3f)', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'robot-blocks-'));
  const store = new ProjectStore(join(folder, 'data'));
  await new SampleService(store, null as unknown as SolidService, localEda).open('hexapod', 'test');
  const blocks = new DesignBlocks(store.dataDir);
  const ids = ['U1', 'U2', 'S2'];
  const summary = saveDesignBlock(store, blocks, { ids, name: 'Control and vision', description: 'Gait controller, vision computer and IMU.' });
  expect(summary).toMatchObject({ id: 'control-and-vision', parts: 3 });
  expect(summary.supplies).toEqual(expect.arrayContaining(['GND']));
  // Saved again under the same name, it is a block of its own; saved over, it replaces it.
  expect(saveDesignBlock(store, blocks, { ids: ['S2'], name: 'Control and vision' }).id).toBe('control-and-vision-2');
  expect(saveDesignBlock(store, blocks, { ids: ['S2'], name: 'IMU alone', replace: 'control-and-vision-2' })).toMatchObject({ id: 'control-and-vision-2', name: 'IMU alone' });
  writeFileSync(join(blocks.folder, 'broken.json'), '{');
  expect(blocks.list()).toMatchObject({ unreadable: ['broken.json'] });
  expect(blocks.list().blocks.map((block) => block.id).sort()).toEqual(['control-and-vision', 'control-and-vision-2']);

  // Which pins each connection joins among the three, by the module and pin — what must be the same in the new project.
  const signature = (designators: Record<string, string>) => {
    const back = Object.fromEntries(Object.entries(designators).map(([from, to]) => [to, from]));
    return store.project.nets.map((net) => net.nodes.filter((node) => back[node.partId]).map((node) => `${back[node.partId]}.${node.pinId}`).sort().join(' '))
      .filter((pins) => pins.includes(' ')).sort();
  };
  const before = signature(Object.fromEntries(ids.map((id) => [id, id])));
  store.newProject('Another robot', 'test');
  const placed = placeDesignBlock(blocks, (command) => store.dispatch(command, 'test'), { id: 'control-and-vision', boardId: 'PCB1', sheetId: 'SCH1', at: { x: 200, y: 200 } });
  const parts = placed.parts as Record<string, string>;
  expect(Object.keys(parts).sort()).toEqual(ids.slice().sort());
  expect(signature(parts)).toEqual(before);
  expect(store.project.parts).toHaveLength(3);
  // Placed again: three more parts, nothing defined twice.
  placeDesignBlock(blocks, (command) => store.dispatch(command, 'test'), { id: 'control-and-vision' });
  expect(store.project.parts).toHaveLength(6);
  // The second one beside the first: none of its drawn wires rests on a pin of the first, nor any pin on a wire.
  const page = projectForSchematicSheet(store.project, 'PCB1', 'SCH1'), symbols = sheetSymbols(page, store.lookup, true, null);
  expect(sheetFindings(symbols, sheetNets(page, store.lookup, symbols))).toEqual([]);
  expect(new Set(store.project.customModules.map((def) => def.id)).size).toBe(store.project.customModules.length);
  expect(blocks.remove('control-and-vision-2')).toEqual({ removed: 'control-and-vision-2' });
  expect(() => blocks.get('control-and-vision-2')).toThrow(/no design block/);
  expect(() => blocks.get('../escape')).toThrow(/no design block/);
}, 120_000);
