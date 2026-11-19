import { Matrix4 } from 'three';
import type { Assembler } from '../hexapod/assembler';
import { TOP, PLATE } from '../hexapod/dims';
import { at, frame } from '../hexapod/kit';
import { BAND_Z, CAMERA, CAGE_POSTS, COVER_POSTS, COVER_Z, CROWN_Z, PANEL_YAWS, ROOF_Z, UPPER_RING_Z, polar } from './dims';
import { PART } from './parts';
import { T2_CAMERA } from './electronics';
import { LIGHTING } from './lighting';

export function buildHead(asm: Assembler, bodyGroup: string, topPlate: string) {
  const group = asm.group('Camera and illuminated armour', bodyGroup);
  const supports = COVER_POSTS.map(([x, y], i) => {
    const post = asm.fixed('fastener.standoff.m3x35-mf', group, `Head support ${i + 1}`, at([x, y, TOP]), `${topPlate}.cover_${i + 1}`, 'bottom');
    const nut = asm.add('fastener.nut.hex-m3', group);
    asm.mate(`${topPlate}.cover_nut_${i + 1}`, `${nut}.face`);
    return post;
  });
  const collar = asm.fixed(PART.collar, group, 'Vented lower body frame', at([0, 0, COVER_Z]), `${supports[0]}.top`, 'post_1');
  COVER_POSTS.forEach((_, i) => asm.screw('m3x10', `${collar}.support_screw_${i + 1}`, group));
  const columns = CAGE_POSTS.map(([x, y], i) => {
    const lower = asm.fixed('fastener.standoff.m3x30', group, `Head column ${i + 1}, lower`, at([x, y, BAND_Z]), `${collar}.column_${i + 1}`, 'bottom');
    asm.screw('m3x10', `${collar}.column_screw_${i + 1}`, group);
    return asm.fixed('fastener.standoff.m3x10-mf', group, `Head column ${i + 1}, upper`, at([x, y, BAND_Z + 30]), `${lower}.top`, 'bottom');
  });
  const upperRing = asm.fixed(PART.upperRing, group, 'Roof and light rail', at([0, 0, UPPER_RING_Z]), `${columns[0]}.top`, 'post_1');
  CAGE_POSTS.forEach((_, i) => asm.screw('m3x10', `${upperRing}.screw_${i + 1}`, group));
  const cassette = asm.fixed(PART.cameraMount, group, 'Camera cassette', at([0, 0, BAND_Z]), `${collar}.camera_1`, 'seat_1');
  for (const n of [1, 2]) asm.nut(asm.screw('m3x12', `${cassette}.screw_${n}`, group), 10.2, group);
  const camera = asm.fixed(T2_CAMERA, group, 'Front camera', frame([0, 1, 0], [0, 0, 1], [1, 0, 0], [CAMERA.radius, 0, CAMERA.z]), `${cassette}.camera`, 'back');
  for (const n of [1, 2, 3, 4]) asm.nut(asm.screw('m2x10', `${camera}.hole${n}`, group), 8.8, group, { module: 'fastener.nut.hex-m2' });
  asm.fixed(PART.bezelInsert, group, 'Lens bezel trim', at([0, 0, BAND_Z]), `${cassette}.bezel_trim`, 'seat');
  const panels = PANEL_YAWS.map((yaw, i) => {
    const pose = new Matrix4().makeRotationZ(yaw * Math.PI / 180).setPosition(0, 0, BAND_Z);
    const panel = asm.fixed(i ? PART.band : PART.frontCover, group, `Body panel ${i + 1}`, pose, `${collar}.band_${i + 1}_1`, 'seat_1');
    for (const n of [1, 2]) asm.nut(asm.screw('m3x12', `${panel}.screw_${n}`, group), 10.2, group);
    return panel;
  });
  const roofs = PANEL_YAWS.map((yaw, i) => {
    const pose = new Matrix4().makeRotationZ(yaw * Math.PI / 180).setPosition(0, 0, ROOF_Z);
    const panel = asm.fixed(i % 2 === 0 ? PART.diffuserRoof : PART.cover, group, `Roof petal ${i + 1}`, pose, `${upperRing}.roof_${i + 1}_1`, 'seat_1');
    for (const n of [1, 2]) asm.nut(asm.screw('m3x12', `${panel}.screw_${n}`, group), 9.2, group);
    return panel;
  });
  const crown = asm.fixed(PART.crown, group, 'Six-bolt crown', at([0, 0, CROWN_Z]), `${roofs[0]}.crown`, 'seat_1');
  PANEL_YAWS.forEach((_, i) => asm.nut(asm.screw('m3x10', `${crown}.screw_${i + 1}`, group), 7.2, group));
  const ring = asm.fixed(LIGHTING.ring, group, '38-pixel status ring', at([0, 0, UPPER_RING_Z]), `${upperRing}.light_strip`, 'seat');
  [0, 120, 240].forEach((yaw, i) => {
    const pose = new Matrix4().makeRotationZ(yaw * Math.PI / 180).setPosition(0, 0, UPPER_RING_Z);
    asm.fixed(PART.statusDiffuser, group, `Frosted status ring ${i + 1}`, pose, `${upperRing}.diffuser_${i + 1}`, 'seat_1');
  });
  const front: string[] = [];
  for (const [row, z] of [202, 210].entries()) for (const angle of [-20.5, 20.5]) {
    const normal = polar(1, angle);
    const radius = 108 - .175 * (z - BAND_Z) - 2.275;
    const pose = frame([-normal[1], normal[0], 0], [0, 0, 1], [...normal, 0], [...polar(radius, angle), z]);
    const i = front.length + 1;
    front.push(asm.fixed(LIGHTING.strip, group, `Front light ${i}`, pose, `${panels[0]}.light_${i}`, 'seat'));
    const lensPose = new Matrix4().makeRotationZ(angle * Math.PI / 180).setPosition(0, 0, BAND_Z);
    asm.fixed(row ? PART.diffuserUpper : PART.diffuserLower, group, `Front diffuser ${i}`, lensPose, `${panels[0]}.diffuser_${i}`, 'seat');
  }
  const hub = asm.fixed(PART.hub, bodyGroup, 'Fixed power and data hub', at([0, 0, TOP - PLATE]), `${topPlate}.hub`, 'top');
  for (const n of [1, 2, 3]) asm.nut(asm.screw('m3x10', `${topPlate}.hub_screw_${n}`, bodyGroup), 8.2, bodyGroup);
  return { camera, collar, upperRing, frontPanel: panels[0], lights: { ring, front }, hub };
}
