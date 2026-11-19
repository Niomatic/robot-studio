import * as THREE from 'three';
import { TRAVEL, type Toolpath } from '@core/gcode';

/** The features a shader can tell apart by colour; more are drawn in the last one's. */
export const MAX_FEATURES = 64;

/**
 * A program's moves on the graphics card (brief 211), drawn once and only told the time: every bead or cut is one
 * instance of a six-sided prism stretched between its two points — as wide and high as the bead, its top where the
 * nozzle was — and travels are lines. The moves' own arrays are handed to the card as they are (the points are shared
 * by both ends of every segment), and the shader hides what is not made yet, cuts the move being made at the tool,
 * leaves out the layers that are not shown and the features that are switched off.
 */
export interface PathObjects {
  work: THREE.Mesh;
  travel: THREE.LineSegments;
  uniforms: PathUniforms;
  dispose(): void;
}

export interface PathUniforms {
  uTime: { value: number };
  uLayerMin: { value: number };
  uLayerMax: { value: number };
  /** How wide a cut is drawn, mm: a mill's path has no width of its own. */
  uCutWidth: { value: number };
  /** 1 where the point of a move is the top of its bead (a printer's), 0 where it is the middle of the line (a mill's). */
  uDrop: { value: number };
  /** Each feature's colour, and in alpha whether it is shown. */
  uColors: { value: THREE.Vector4[] };
  uTravel: { value: THREE.Color };
  uTravelOn: { value: number };
}

const VERTEX = /* glsl */ `
attribute vec3 iStart;
attribute vec3 iEnd;
attribute float iT0;
attribute float iT1;
attribute float iW;
attribute float iH;
attribute float iF;
attribute float iK;
attribute float iL;
uniform float uTime;
uniform float uLayerMin;
uniform float uLayerMax;
uniform float uCutWidth;
uniform float uDrop;
uniform vec4 uColors[${MAX_FEATURES}];
varying vec3 vColor;
varying vec3 vN;
void main() {
  vec4 c = uColors[int(min(iF, ${MAX_FEATURES - 1}.0) + 0.5)];
  if (iK < 0.5 || iT0 >= uTime || iL < uLayerMin - 0.5 || iL > uLayerMax + 0.5 || c.a < 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // The move being made is drawn as far as the tool has come.
  float done = iT1 > uTime ? clamp((uTime - iT0) / max(iT1 - iT0, 1e-6), 0.0, 1.0) : 1.0;
  vec3 seg = iEnd - iStart;
  float len = length(seg);
  vec3 d = len > 1e-6 ? seg / len : vec3(1.0, 0.0, 0.0);
  vec3 ref = abs(d.z) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
  vec3 side = normalize(cross(d, ref));
  vec3 up = cross(side, d);
  float w = iW > 0.0 ? iW : uCutWidth;
  float h = iH > 0.0 ? iH : w;
  // A bead runs on a little past its ends, so that corners close.
  float ext = w * 0.35;
  float x = mix(-ext, len * done + ext * done, position.x);
  vec3 p = iStart + d * x + side * (position.y * w * 0.5) + up * (position.z * h * 0.5) - vec3(0.0, 0.0, uDrop * h * 0.5);
  vN = normalize(normalMatrix * (side * normal.y + up * normal.z));
  vColor = c.rgb;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying vec3 vN;
void main() {
  vec3 n = normalize(vN);
  // A light over the viewer's left shoulder, and a weaker one from the other side: shapes read as you turn them.
  vec3 key = normalize(vec3(-0.35, 0.55, 0.76));
  float k = max(dot(n, key), 0.0);
  float fill = max(dot(n, normalize(vec3(0.6, -0.25, 0.4))), 0.0);
  float spec = pow(max(dot(reflect(-key, n), vec3(0.0, 0.0, 1.0)), 0.0), 20.0);
  gl_FragColor = vec4(vColor * (0.34 + 0.6 * k + 0.16 * fill) + vec3(0.16 * spec), 1.0);
  #include <colorspace_fragment>
}
`;

const TRAVEL_VERTEX = /* glsl */ `
attribute float aT;
attribute float aL;
uniform float uLayerMin;
uniform float uLayerMax;
varying float vT;
varying float vHide;
void main() {
  vT = aT;
  vHide = aL < uLayerMin - 0.5 || aL > uLayerMax + 0.5 ? 1.0 : 0.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const TRAVEL_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uTravel;
uniform float uTravelOn;
varying float vT;
varying float vHide;
void main() {
  if (vHide > 0.5 || vT > uTime || uTravelOn < 0.5) discard;
  gl_FragColor = vec4(uTravel, 0.55);
  #include <colorspace_fragment>
}
`;

/** The six-sided prism every bead is drawn with: x along the move 0 … 1, y across, z up; its normals on the sides. */
function prism(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  const pos: number[] = [];
  const nor: number[] = [];
  const ring = [0, 60, 120, 180, 240, 300].map((deg) => (deg * Math.PI) / 180);
  for (const x of [0, 1]) {
    for (const a of ring) {
      // Flat on top and below, pointed at the sides: a bead pressed onto the one under it.
      const y = Math.cos(a);
      const z = Math.sin(a) > 0 ? 1 : Math.sin(a) < 0 ? -1 : 0;
      pos.push(x, y, z);
      nor.push(0, Math.cos(a), Math.sin(a));
    }
  }
  const index: number[] = [];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    index.push(i, j, 6 + i, j, 6 + j, 6 + i);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}

export function buildPath(tp: Toolpath): PathObjects {
  const uniforms: PathUniforms = {
    uTime: { value: tp.totals.time_s + 1 },
    uLayerMin: { value: 0 },
    uLayerMax: { value: 1e9 },
    uCutWidth: { value: 0.6 },
    uDrop: { value: tp.process === 'additive' ? 1 : 0 },
    uColors: { value: Array.from({ length: MAX_FEATURES }, () => new THREE.Vector4(1, 1, 1, 1)) },
    uTravel: { value: new THREE.Color('#7f9fd8') },
    uTravelOn: { value: 1 },
  };

  // The beads and cuts: one instance a move; travels are among them and the shader leaves them out.
  const g = prism();
  const points = new THREE.InstancedInterleavedBuffer(tp.points, 3, 1);
  g.setAttribute('iStart', new THREE.InterleavedBufferAttribute(points, 3, 0));
  g.setAttribute('iEnd', new THREE.InterleavedBufferAttribute(points, 3, 3));
  const times = new Float32Array(tp.count + 1);
  times.set(tp.time, 1);
  const t = new THREE.InstancedInterleavedBuffer(times, 1, 1);
  g.setAttribute('iT0', new THREE.InterleavedBufferAttribute(t, 1, 0));
  g.setAttribute('iT1', new THREE.InterleavedBufferAttribute(t, 1, 1));
  g.setAttribute('iW', new THREE.InstancedBufferAttribute(tp.width, 1));
  g.setAttribute('iH', new THREE.InstancedBufferAttribute(tp.height, 1));
  g.setAttribute('iF', new THREE.InstancedBufferAttribute(tp.feature, 1));
  g.setAttribute('iK', new THREE.InstancedBufferAttribute(tp.kind, 1));
  // three binds a 32-bit integer array as an integer input, which a float attribute is not: the layers go over as floats.
  g.setAttribute('iL', new THREE.InstancedBufferAttribute(Float32Array.from(tp.layer), 1));
  // The instance buffers end one short of the shared arrays' last point.
  g.instanceCount = tp.count;
  const box = tp.bounds.all;
  g.boundingSphere = box ? new THREE.Sphere(new THREE.Vector3(...box.min.map((v, a) => (v + box.max[a]) / 2)), Math.hypot(...box.max.map((v, a) => v - box.min[a])) / 2 + 5) : new THREE.Sphere();
  const work = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: uniforms as unknown as Record<string, THREE.IUniform> }));
  work.frustumCulled = false;

  // Travels: a line each, its two ends with their times, so that it is drawn only as far as the tool went.
  let travels = 0;
  for (let i = 0; i < tp.count; i++) if (tp.kind[i] === TRAVEL) travels++;
  const pos = new Float32Array(travels * 6);
  const at = new Float32Array(travels * 2);
  const layer = new Float32Array(travels * 2);
  for (let i = 0, k = 0; i < tp.count; i++) {
    if (tp.kind[i] !== TRAVEL) continue;
    pos.set(tp.points.subarray(3 * i, 3 * i + 6), 6 * k);
    at[2 * k] = times[i];
    at[2 * k + 1] = times[i + 1];
    layer[2 * k] = layer[2 * k + 1] = tp.layer[i];
    k++;
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tg.setAttribute('aT', new THREE.BufferAttribute(at, 1));
  tg.setAttribute('aL', new THREE.BufferAttribute(layer, 1));
  tg.boundingSphere = g.boundingSphere.clone();
  const travel = new THREE.LineSegments(tg, new THREE.ShaderMaterial({ vertexShader: TRAVEL_VERTEX, fragmentShader: TRAVEL_FRAGMENT, uniforms: uniforms as unknown as Record<string, THREE.IUniform>, transparent: true, depthWrite: false }));
  travel.frustumCulled = false;

  return {
    work,
    travel,
    uniforms,
    dispose() {
      g.dispose();
      tg.dispose();
      (work.material as THREE.Material).dispose();
      (travel.material as THREE.Material).dispose();
    },
  };
}
