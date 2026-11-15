import { crc32, deflateSync } from 'node:zlib';
import { applyCommand, type Command } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import type { Project } from '@core/types';

/** A wired two-module carrier, built only in memory for engine tests. */
export function electricalFixture(): Project {
  let project = createProject('KiCad fixture with spaces');
  const run = (cmd: Command) => { project = applyCommand(project, cmd, () => undefined).project; };
  run({ type: 'module.define', module: {
    id: 'test.header', name: 'Signal header', category: 'controller',
    geometry: { primitives: [{ shape: { type: 'box', size: [5, 8, 2] } }] },
    pins: [{ id: 'SIG', name: 'Signal', kind: 'io', pos: [0, 0] }, { id: 'NC', name: 'Unused', kind: 'passive', pos: [0, 2.54] }],
  } });
  run({ type: 'part.add', moduleId: 'test.header' });
  run({ type: 'part.add', moduleId: 'test.header' });
  const [left, right] = project.parts;
  run({ type: 'net.connect', name: 'SIGNAL', pins: [{ partId: left.id, pinId: 'SIG' }, { partId: right.id, pinId: 'SIG' }] });
  run({ type: 'pcb.place', partId: left.id, x: 20, y: 20 });
  run({ type: 'pcb.place', partId: right.id, x: 40, y: 20 });
  run({ type: 'pcb.trace.add', net: 'SIGNAL', points: [[20, 20], [40, 20]], width: 0.25 });
  return project;
}

export const fixtureLookup = (project: Project) => makeLookup(project, () => undefined);

const chunk = (type: string, data: Buffer) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
  return Buffer.concat([head, data, crc]);
};

/** A grey PNG of this size; with `ppm`, a pHYs chunk that states that many pixels per metre. */
export function png(width: number, height: number, ppm?: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width); ihdr.writeUInt32BE(height, 4); ihdr.set([8, 0, 0, 0, 0], 8);
  const rows = Buffer.concat(Array.from({ length: height }, () => Buffer.from([0, ...Array(width).fill(128)])));
  const phys = ppm === undefined ? [] : [chunk('pHYs', Buffer.from([...[24, 16, 8, 0].map((s) => (ppm >>> s) & 255), ...[24, 16, 8, 0].map((s) => (ppm >>> s) & 255), 1]))];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), ...phys, chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
