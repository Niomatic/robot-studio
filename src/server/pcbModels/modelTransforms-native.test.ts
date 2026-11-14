import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Box3, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { poseMatrix } from '@core/math';
import { createProject } from '@core/project';
import { resolvedFootprint } from '@core/pcbFootprint';
import type { ModuleDef } from '@core/types';
import { footprintText } from '../kicad/footprintText';
import { configureNativeBoard } from '../kicad/board';
import { locateKicad } from '../kicad/locator';
import { runKicad } from '../kicad/process';
import { resolvePcbModel } from './index';

const gltf = async (path: string) => {
  const bytes = readFileSync(path);
  return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
};
const axes = () => new Matrix4().makeRotationX(Math.PI / 2).scale(new Vector3(1000, 1000, 1000));

it('actual native top/bottom model placement agrees with live source frames, raw vendor offset and arbitrary rotation', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot model transform proof '));
  const model = { assetId: 'adafruit-815-revc', offset: [-29.21, -6.223, 12] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] };
  const asset = resolvePcbModel(model.assetId), step = join(folder, asset.fileName);
  writeFileSync(step, asset.bytes);
  const f = resolvedFootprint({ id: 'proof', footprint: { width: 62.23, height: 25.4, pads: [], models: [model] } } as unknown as ModuleDef);
  const witness: unknown[] = [];
  for (const rotation of [[0, 0, 0], [0, 0, 90], [180, 0, 90], [17, 23, 41]] as [number, number, number][]) for (const bottom of [false, true]) {
    model.rotation = rotation;
    f.models[0].rotation = rotation;
    const footprint = footprintText(f, 'Proof', [step.replaceAll('\\', '/')], { reference: 'U1', value: 'proof', x: 0, y: 0, rotation: 30, bottom, nets: new Map() });
    const board = await configureNativeBoard(`(kicad_pcb (version 20241229) (generator "pcbnew") (general (thickness 1.6)) (paper "A4") (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user)) (setup)\n${footprint}\n(gr_rect (start -80 -80) (end 80 80) (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts")))`, createProject().pcb);
    const input = join(folder, `${bottom ? 'bottom' : 'top'}-${rotation.join('-')}.kicad_pcb`), output = input + '.glb';
    writeFileSync(input, board);
    const result = await runKicad(cli.path, ['pcb', 'export', 'glb', '--no-board-body', '--user-origin', '0x0mm', '--force', '--output', output, input], { timeoutMs: 120_000, cwd: folder });
    expect(result.code, result.stderr + result.stdout).toBe(0);
    const actual = await gltf(output);
    actual.applyMatrix4(axes()); actual.updateMatrixWorld(true);
    // Native origin is the bottom dielectric; live origin is the whole copper stack centre.
    const actualBox = new Box3().setFromObject(actual, true).translate(new Vector3(0, 0, -(.8 - .035)));
    const expected = await gltf(resolve('src/renderer/src/assets/pcb-models', model.assetId + '.glb'));
    const transform = new Matrix4().makeRotationZ(Math.PI / 6);
    if (bottom) transform.multiply(new Matrix4().makeRotationY(Math.PI));
    transform.setPosition(0, 0, bottom ? -.8 : .8).multiply(poseMatrix(model.offset, model.rotation)).multiply(axes());
    expected.applyMatrix4(transform); expected.updateMatrixWorld(true);
    const expectedBox = new Box3().setFromObject(expected, true);
    witness.push({ bottom, rotation, actual: { min: actualBox.min.toArray(), max: actualBox.max.toArray() }, live: { min: expectedBox.min.toArray(), max: expectedBox.max.toArray() } });
    writeFileSync(join(folder, 'witness.json'), JSON.stringify(witness, null, 2));
    for (const [a, b] of [[actualBox.min.toArray(), expectedBox.min.toArray()], [actualBox.max.toArray(), expectedBox.max.toArray()]]) for (let axis = 0; axis < 3; axis++) expect(Math.abs(a[axis] - b[axis]), `${bottom ? 'bottom' : 'top'} axis ${axis}`).toBeLessThan(.02);
  }
  writeFileSync(join(folder, 'witness.json'), JSON.stringify(witness, null, 2));
  if (process.env.ROBOT_PCB_MODEL_EVIDENCE) writeFileSync(process.env.ROBOT_PCB_MODEL_EVIDENCE, JSON.stringify({ kicad: cli.version, tolerance_mm: .02, poses: witness }, null, 2) + '\n');
  console.info(`Native/live model transform evidence: ${folder}`);
}, 120_000);
