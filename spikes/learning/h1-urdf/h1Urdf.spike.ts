import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { joints, rigidGroups, type JointMate } from '@core/joints';
import { portWorld } from '@core/mate';
import { poseMatrix } from '@core/math';
import { makeLookup } from '@core/project';
import { moduleFeatures } from '@core/solidShape';
import type { PartInstance, Project } from '@core/types';
import { localEda } from '../../../src/server/eda/Eda';
import { localKernel } from '../../../src/server/kernel/Kernel';
import { SampleService } from '../../../src/server/samples/SampleService';
import { SolidService } from '../../../src/server/solids/SolidService';
import { ProjectStore } from '../../../src/server/store';

/**
 * L0, step 3: Hexapod H1 written by hand as a URDF with meshes, the way package L2 will write it.
 * Bodies are the rigid groups buildMjcf uses; each is one binary STL of its parts in the body's frame
 * (metres, frames parallel to the world in the built pose); mass, centre and inertia are integrated
 * from the kernel's meshes, each part scaled to its catalogue mass. Writes to $L0/h1 (default D:/RS-L0/h1).
 *
 * Run: npx vitest run --config spikes/learning/vitest.config.mts h1Urdf
 */

const OUT = join(process.env.L0 ?? 'D:/RS-L0', 'h1');
const MM = 0.001;
const n = (v: number) => (Math.abs(v) < 1e-12 ? '0' : Number(v.toPrecision(7)).toString());

interface Tri { a: Vector3; b: Vector3; c: Vector3 }
interface Body { key: string; name: string; parts: PartInstance[]; origin: Vector3; joint?: { mate: JointMate; axis: Vector3 }; parent?: Body }

/** Binary STL → triangles. */
function readStl(bytes: Uint8Array): Tri[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  const tris: Tri[] = [];
  for (let i = 0; i < count; i++) {
    const at = 84 + i * 50 + 12;
    const p = (k: number) => new Vector3(view.getFloat32(at + k * 12, true), view.getFloat32(at + k * 12 + 4, true), view.getFloat32(at + k * 12 + 8, true));
    tris.push({ a: p(0), b: p(1), c: p(2) });
  }
  return tris;
}

function writeStl(tris: Tri[]): Uint8Array {
  const out = new Uint8Array(84 + tris.length * 50);
  const view = new DataView(out.buffer);
  view.setUint32(80, tris.length, true);
  tris.forEach((t, i) => {
    const at = 84 + i * 50;
    const nrm = new Vector3().subVectors(t.b, t.a).cross(new Vector3().subVectors(t.c, t.a)).normalize();
    [nrm, t.a, t.b, t.c].forEach((v, k) => [v.x, v.y, v.z].forEach((x, j) => view.setFloat32(at + k * 12 + j * 4, x, true)));
  });
  return out;
}

/** Volume, first and second moments of a closed mesh (signed tetrahedra from the origin). */
function moments(tris: Tri[]) {
  let vol = 0;
  const c = new Vector3();
  const s = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const { a, b, c: cc } of tris) {
    const det = a.dot(new Vector3().crossVectors(b, cc));
    vol += det / 6;
    c.addScaledVector(new Vector3().add(a).add(b).add(cc), det / 24);
    const sum = new Vector3().add(a).add(b).add(cc);
    const vs = [a, b, cc];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let acc = sum.getComponent(i) * sum.getComponent(j);
      for (const v of vs) acc += v.getComponent(i) * v.getComponent(j);
      s[i * 3 + j] += (det / 120) * acc;
    }
  }
  return { vol, first: c, second: s };
}

it('writes H1 as a URDF with meshes', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rs-l0-h1-'));
  const store = new ProjectStore(dataDir);
  const solids = new SolidService(store, localKernel, dataDir);
  const project: Project = await new SampleService(store, solids, { ...localEda, route: async () => { throw new Error('H1 should use its reference copper'); } }).buildHexapod();
  const lookup = makeLookup(project, store.libraryLookup);

  // Bodies as buildMjcf makes them: rigid groups of the parts that are solid and shown (wires are left out).
  const group = rigidGroups(project);
  const bodies = new Map<string, Body>();
  for (const part of project.parts) {
    if (!lookup(part.moduleId) || part.visible === false || part.route) continue;
    const key = group.get(part.id)!;
    if (!bodies.has(key)) bodies.set(key, { key, name: '', parts: [], origin: new Vector3() });
    bodies.get(key)!.parts.push(part);
  }
  const notes: string[] = [];
  for (const mate of joints(project)) {
    const parent = bodies.get(group.get(mate.a.partId)!), child = bodies.get(group.get(mate.b.partId)!);
    const aPart = project.parts.find((p) => p.id === mate.a.partId)!;
    const port = lookup(aPart.moduleId)?.ports?.find((x) => x.id === mate.a.portId);
    if (!parent || !child || !port || parent === child || child.parent) { notes.push(`joint ${mate.joint.name} left out`); continue; }
    const at = portWorld(aPart, port);
    child.origin.set(...at.position);
    child.joint = { mate, axis: new Vector3(...at.axis) };
    child.parent = parent;
    child.name = mate.joint.name.replace(/[^A-Za-z0-9]+/g, '_');
  }
  const roots = [...bodies.values()].filter((b) => !b.parent);
  expect(roots).toHaveLength(1);
  roots[0].name = 'base';

  mkdirSync(join(OUT, 'meshes'), { recursive: true });
  const links: string[] = [], jointXml: string[] = [], summary: Record<string, unknown>[] = [];
  const stlCache = new Map<string, Tri[]>();
  let total = 0;
  for (const body of bodies.values()) {
    const tris: Tri[] = [];
    let mass = 0;
    const first = new Vector3();
    const second = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const part of body.parts) {
      const def = lookup(part.moduleId)!;
      if (!stlCache.has(def.id)) {
        const features = moduleFeatures(def);
        stlCache.set(def.id, features.length ? readStl(await localKernel.exportAs(features, solids.assetsFor(features), 'stl')) : []);
      }
      const place = new Matrix4().makeTranslation(-body.origin.x, -body.origin.y, -body.origin.z).multiply(poseMatrix(part.position, part.rotation));
      const mine = stlCache.get(def.id)!.map((t) => ({ a: t.a.clone().applyMatrix4(place).multiplyScalar(MM), b: t.b.clone().applyMatrix4(place).multiplyScalar(MM), c: t.c.clone().applyMatrix4(place).multiplyScalar(MM) }));
      tris.push(...mine);
      const kg = (def.mass_g ?? 1) / 1000;
      if (def.mass_g === undefined) notes.push(`${part.id} has no mass (1 g used)`);
      const m = moments(mine);
      if (m.vol <= 1e-12) { notes.push(`${part.id} (${def.id}) has no closed volume: a point mass at its centre`); }
      const rho = m.vol > 1e-12 ? kg / m.vol : 0;
      const centre = m.vol > 1e-12 ? m.first.clone().divideScalar(m.vol) : new Vector3(...part.position).sub(body.origin).multiplyScalar(MM);
      mass += kg;
      first.addScaledVector(centre, kg);
      if (rho) m.second.forEach((v, i) => (second[i] += rho * v));
      else for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) second[i * 3 + j] += kg * centre.getComponent(i) * centre.getComponent(j);
    }
    total += mass;
    const com = first.clone().divideScalar(mass);
    // Inertia about the origin from the second moments, then about the centre of mass.
    const tr = second[0] + second[4] + second[8];
    const I = (i: number, j: number) => (i === j ? tr : 0) - second[i * 3 + j] - mass * ((i === j ? com.lengthSq() : 0) - com.getComponent(i) * com.getComponent(j));
    const file = `meshes/${body.name}.stl`;
    writeFileSync(join(OUT, file), writeStl(tris));
    links.push([
      `  <link name="${body.name}">`,
      `    <inertial><origin xyz="${n(com.x)} ${n(com.y)} ${n(com.z)}"/><mass value="${n(mass)}"/>`,
      `      <inertia ixx="${n(I(0, 0))}" iyy="${n(I(1, 1))}" izz="${n(I(2, 2))}" ixy="${n(I(0, 1))}" ixz="${n(I(0, 2))}" iyz="${n(I(1, 2))}"/></inertial>`,
      `    <visual><geometry><mesh filename="${file}"/></geometry></visual>`,
      `    <collision><geometry><mesh filename="${file}"/></geometry></collision>`,
      '  </link>',
    ].join('\n'));
    summary.push({ link: body.name, parts: body.parts.length, triangles: tris.length, mass_kg: +mass.toFixed(4), com: com.toArray().map((v) => +v.toFixed(4)) });
    if (body.joint && body.parent) {
      const j = body.joint.mate.joint;
      const driver = j.actuator ? lookup(project.parts.find((p) => p.id === j.actuator)?.moduleId ?? '') : undefined;
      const stall = Number(driver?.specs.stall_torque_Nm) || 1;
      const speed = (Number(driver?.specs.speed_dps) || 360) * (Math.PI / 180);
      const rel = body.origin.clone().sub(body.parent.origin).multiplyScalar(MM);
      const rad = (d: number) => (d - j.value) * (Math.PI / 180);
      const ax = body.joint.axis;
      jointXml.push([
        `  <joint name="${body.name}" type="revolute">`,
        `    <parent link="${body.parent.name}"/><child link="${body.name}"/>`,
        `    <origin xyz="${n(rel.x)} ${n(rel.y)} ${n(rel.z)}" rpy="0 0 0"/><axis xyz="${n(ax.x)} ${n(ax.y)} ${n(ax.z)}"/>`,
        `    <limit lower="${n(rad(j.min))}" upper="${n(rad(j.max))}" effort="${n(stall)}" velocity="${n(speed)}"/>`,
        '  </joint>',
      ].join('\n'));
    }
  }
  const urdf = ['<?xml version="1.0"?>', `<robot name="hexapod_h1">`, ...links, ...jointXml, '</robot>', ''].join('\n');
  writeFileSync(join(OUT, 'h1.urdf'), urdf);
  writeFileSync(join(OUT, 'h1.summary.json'), JSON.stringify({ total_mass_kg: +total.toFixed(4), links: summary, notes: [...new Set(notes)] }, null, 1));
  expect(jointXml).toHaveLength(18);
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* Windows may hold it */ }
});
