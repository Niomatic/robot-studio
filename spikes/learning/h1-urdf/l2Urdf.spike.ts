import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { it } from 'vitest';
import { makeLookup } from '@core/project';
import { buildRobotModel } from '@core/robotModel';
import { writeMjcf } from '@core/mjcf';
import { writeUrdf } from '@core/urdf';
import { localEda } from '../../../src/server/eda/Eda';
import { localKernel } from '../../../src/server/kernel/Kernel';
import { SampleService } from '../../../src/server/samples/SampleService';
import { PhysicsShapes } from '../../../src/server/sim/PhysicsShapes';
import { SolidService } from '../../../src/server/solids/SolidService';
import { ProjectStore } from '../../../src/server/store';

/**
 * L0 against L2: Hexapod H1's URDF as package L2 writes it (what `export_robot_description urdf` writes), into
 * $L0/h1-l2 (default D:/RS-L0/h1-l2), to be put through Isaac Lab's converter and trained on; and its MJCF, into mjcf/.
 *
 * Run: npx vitest run --config spikes/learning/vitest.config.mts l2Urdf
 */
const OUT = join(process.env.L0 ?? 'D:/RS-L0', 'h1-l2');

it('writes H1 as L2 writes it', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rs-l0-l2-'));
  const store = new ProjectStore(dataDir);
  const solids = new SolidService(store, localKernel, dataDir);
  const project = await new SampleService(store, solids, { ...localEda, route: async () => { throw new Error('H1 should use its reference copper'); } }).buildHexapod();
  const lookup = makeLookup(project, store.libraryLookup);
  const model = buildRobotModel(project, lookup, await new PhysicsShapes(solids).of(project, lookup, { visuals: true }));
  const urdf = writeUrdf(model);
  for (const [file, bytes] of Object.entries({ 'h1.urdf': Buffer.from(urdf.urdf, 'utf8'), ...urdf.files })) {
    mkdirSync(dirname(join(OUT, file)), { recursive: true });
    writeFileSync(join(OUT, file), bytes);
  }
  // And the MJCF it writes (export_robot_description mjcf), for Isaac Lab's MJCF converter.
  const mjcf = writeMjcf(model, { meshdir: 'meshes' });
  for (const [file, bytes] of Object.entries({ 'h1.xml': Buffer.from(mjcf.xml, 'utf8'), ...Object.fromEntries(Object.entries(mjcf.files ?? {}).map(([k, v]) => [`meshes/${k}`, v])) })) {
    mkdirSync(dirname(join(OUT, 'mjcf', file)), { recursive: true });
    writeFileSync(join(OUT, 'mjcf', file), bytes);
  }
  writeFileSync(join(OUT, 'h1.summary.json'), JSON.stringify({
    mass_kg: model.mass_kg,
    bodies: model.bodies.map((b) => ({ name: b.name, parent: b.parent, mass_kg: b.inertial.mass, collisions: b.collisions.length, visuals: b.visuals.length })),
    joints: model.joints.map((j) => ({ name: j.name, model_name: j.mj, lower: j.lower, upper: j.upper })),
    files: Object.keys(urdf.files).length,
    notes: urdf.notes,
  }, null, 1));
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* Windows may hold it */ }
});
