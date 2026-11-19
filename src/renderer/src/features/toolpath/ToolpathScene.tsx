import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { layerAt, toolAt, type Box3, type Toolpath } from '@core/gcode';
import { DEG2RAD } from '@core/math';
import type { Theme } from '@core/types';
import type { Machine } from '@core/workshop';
import { SCENE } from '@/three/theme';
import { VIEW_MOUSE, useZoomSpeed } from '@/three/viewMouse';
import type { PlayClock } from './clock';
import { MAX_FEATURES, buildPath, type PathObjects } from './pathMesh';

/** What the person chose to see. */
export interface ToolpathView {
  colors: string[];
  hidden: ReadonlySet<number>;
  travel: boolean;
  tool: boolean;
  onlyLayer: boolean;
}

/** From where the work is looked at first: the front-right, from above. */
const FROM = new THREE.Vector3(0.9, -1.3, 1.05).normalize();
const UP = new THREE.Vector3(0, 0, 1);

/**
 * The program in 3D (brief 211): the bed it is printed on, or the stock a mill cuts, the path drawn as far as the clock
 * says, and the nozzle or the cutter where the clock has it. Drawn only when something changes, or while it plays.
 */
export function ToolpathCanvas({ tp, machine, theme, clock, view, fit }: { tp: Toolpath; machine?: Machine; theme: Theme; clock: PlayClock; view: ToolpathView; fit: number }) {
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true }} camera={{ position: [200, -260, 220], up: [0, 0, 1], fov: 32, near: 0.5, far: 60000 }} style={{ background: SCENE[theme].background }}>
      <ambientLight intensity={0.8} />
      <directionalLight position={[-120, -160, 300]} intensity={1.6} />
      <directionalLight position={[200, 140, 120]} intensity={0.5} />
      <Ground tp={tp} machine={machine} theme={theme} />
      <Path tp={tp} clock={clock} view={view} theme={theme} />
      <Controls />
      <Framing box={tp.bounds.part ?? tp.bounds.all} fit={fit} />
    </Canvas>
  );
}

function Controls() {
  const zoomSpeed = useZoomSpeed();
  // A resized canvas is cleared: drawn again, though nothing else changed.
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [size, invalidate]);
  return <OrbitControls makeDefault mouseButtons={VIEW_MOUSE} enableDamping dampingFactor={0.14} zoomSpeed={zoomSpeed} />;
}

/** The path and the tool, moved on by the clock on every frame. */
function Path({ tp, clock, view, theme }: { tp: Toolpath; clock: PlayClock; view: ToolpathView; theme: Theme }) {
  const objects = useMemo<PathObjects>(() => buildPath(tp), [tp]);
  useEffect(() => () => objects.dispose(), [objects]);
  const invalidate = useThree((s) => s.invalidate);
  const tool = useRef<THREE.Group>(null);
  const cutter = useRef<THREE.Group>(null);
  const at = useMemo(() => new Float32Array(3), []);
  const viewRef = useRef(view);
  viewRef.current = view;

  // What is shown: colours, the features switched off, travels, how wide a cut is drawn.
  useEffect(() => {
    const u = objects.uniforms;
    view.colors.slice(0, MAX_FEATURES).forEach((hex, i) => {
      const c = new THREE.Color(hex);
      u.uColors.value[i].set(c.r, c.g, c.b, view.hidden.has(i) ? 0 : 1);
    });
    u.uTravelOn.value = view.travel ? 1 : 0;
    u.uTravel.value.set(view.colors[tp.features.findIndex((f) => !f.work)] ?? (theme === 'dark' ? '#7f9fd8' : '#4a6ab0'));
    const box = tp.bounds.work;
    const diag = box ? Math.hypot(...box.max.map((v, a) => v - box.min[a])) : 100;
    u.uCutWidth.value = Math.min(1.6, Math.max(0.25, diag / 450));
    invalidate();
  }, [objects, view, tp, theme, invalidate]);

  // A frame when the person moves the clock; frame after frame while it plays.
  useEffect(() => clock.subscribe(() => invalidate()), [clock, invalidate]);

  useFrame((_, delta) => {
    clock.advance(Math.min(delta, 0.1), performance.now());
    const u = objects.uniforms;
    // At the very end everything is shown, also the last move's own end.
    u.uTime.value = clock.t >= clock.total ? clock.total + 1 : clock.t;
    const layer = layerAt(tp, clock.t);
    u.uLayerMin.value = viewRef.current.onlyLayer ? layer : 0;
    u.uLayerMax.value = viewRef.current.onlyLayer ? layer : 1e9;
    if (tool.current) {
      const { seg } = toolAt(tp, clock.t, at);
      tool.current.position.set(at[0], at[1], at[2]);
      tool.current.visible = viewRef.current.tool;
      // The cutter in use, as wide as the program says it is (6 mm where it does not).
      const d = tp.toolDiameters[tp.tool[seg]] ?? 6;
      cutter.current?.scale.set(d / 6, 1, d / 6);
    }
    if (clock.playing) invalidate();
  });

  return (
    <>
      <primitive object={objects.work} />
      <primitive object={objects.travel} />
      <group ref={tool}>
        {tp.process === 'subtractive' ? (
          <group ref={cutter} rotation={[Math.PI / 2, 0, 0]}>
            <Cutter />
          </group>
        ) : (
          <Nozzle />
        )}
      </group>
    </>
  );
}

/** A printer's hot end: the nozzle's tip where the bead is laid, its heater block above. */
function Nozzle() {
  return (
    <group>
      <mesh position={[0, 0, 2.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[2.6, 5, 24]} />
        <meshStandardMaterial color="#d4a843" metalness={0.75} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0, 9]}>
        <boxGeometry args={[12, 10, 7]} />
        <meshStandardMaterial color="#a8b0bd" metalness={0.6} roughness={0.4} transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <Tip />
    </group>
  );
}

/** A mill's cutter of 6 mm — scaled to the tool in use —, standing up its own Y: its tip where it cuts, its shank and collet above. */
function Cutter() {
  return (
    <group>
      <mesh position={[0, 12, 0]}>
        <cylinderGeometry args={[3, 3, 24, 28]} />
        <meshStandardMaterial color="#cdd3dc" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, 32, 0]}>
        <cylinderGeometry args={[7.7, 6.3, 16, 28]} />
        <meshStandardMaterial color="#6f7885" metalness={0.7} roughness={0.35} transparent opacity={0.85} />
      </mesh>
      <Tip />
    </group>
  );
}

/** A point of light at the tool's tip, seen through the beads round it. */
function Tip() {
  return (
    <mesh renderOrder={10}>
      <sphereGeometry args={[0.9, 16, 12]} />
      <meshBasicMaterial color="#ff4d6d" depthTest={false} transparent opacity={0.95} />
    </mesh>
  );
}

/** What the work stands on: a printer's bed with its build volume, a mill's stock and table — or a plate round the work. */
function Ground({ tp, machine, theme }: { tp: Toolpath; machine?: Machine; theme: Theme }) {
  const work = tp.bounds.work ?? tp.bounds.all;
  const printer = tp.process === 'additive' && machine?.kind === 'printer';
  const [x0, y0, x1, y1] = printer ? [0, 0, machine.size[0], machine.size[1]] : work ? [work.min[0] - 15, work.min[1] - 15, work.max[0] + 15, work.max[1] + 15] : [-50, -50, 50, 50];
  const z = tp.process === 'subtractive' && work ? work.min[2] - 0.02 : -0.02;
  const grid = useMemo(() => gridLines(x0, y0, x1, y1, z, theme), [x0, y0, x1, y1, z, theme]);
  useEffect(() => () => grid.geometry.dispose(), [grid]);
  const stock = tp.process === 'subtractive' && work && work.min[2] < -0.01 ? work : null;
  const plate = theme === 'dark' ? '#161a22' : '#d3d8df';
  return (
    <>
      <mesh position={[(x0 + x1) / 2, (y0 + y1) / 2, z - 0.45]}>
        <boxGeometry args={[x1 - x0, y1 - y0, 0.8]} />
        <meshStandardMaterial color={plate} roughness={0.9} />
      </mesh>
      <primitive object={grid} />
      {printer && machine.size[2] > 0 && <Volume box={{ min: [0, 0, 0], max: [machine.size[0], machine.size[1], machine.size[2]] }} theme={theme} />}
      {stock && <Stock box={stock} theme={theme} />}
    </>
  );
}

function gridLines(x0: number, y0: number, x1: number, y1: number, z: number, theme: Theme): THREE.LineSegments {
  const pos: number[] = [];
  const col: number[] = [];
  const minor = new THREE.Color(SCENE[theme].gridMajor);
  const major = new THREE.Color(theme === 'dark' ? '#3a4356' : '#9aa3b0');
  const line = (ax: number, ay: number, bx: number, by: number, c: THREE.Color) => {
    pos.push(ax, ay, z, bx, by, z);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
  };
  const step = 10;
  for (let x = Math.ceil(x0 / step) * step; x <= x1 + 1e-6; x += step) line(x, y0, x, y1, Math.round(x) % 50 === 0 ? major : minor);
  for (let y = Math.ceil(y0 / step) * step; y <= y1 + 1e-6; y += step) line(x0, y, x1, y, Math.round(y) % 50 === 0 ? major : minor);
  // The edge of the bed.
  line(x0, y0, x1, y0, major);
  line(x1, y0, x1, y1, major);
  line(x1, y1, x0, y1, major);
  line(x0, y1, x0, y0, major);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true }));
}

/** A printer's build volume: its edges, faint. */
function Volume({ box, theme }: { box: Box3; theme: Theme }) {
  const size = box.max.map((v, a) => v - box.min[a]) as [number, number, number];
  const geometry = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(...size)), [size[0], size[1], size[2]]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments position={box.min.map((v, a) => v + size[a] / 2) as [number, number, number]} geometry={geometry}>
      <lineBasicMaterial color={theme === 'dark' ? '#2b3242' : '#b7bec9'} transparent opacity={0.8} />
    </lineSegments>
  );
}

/** A mill's stock, as far as the cuts tell it: from the deepest cut up to zero, round the cuts. See-through. */
function Stock({ box, theme }: { box: Box3; theme: Theme }) {
  const size: [number, number, number] = [box.max[0] - box.min[0] + 4, box.max[1] - box.min[1] + 4, -box.min[2]];
  const center: [number, number, number] = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, box.min[2] / 2];
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(...size)), [size[0], size[1], size[2]]);
  useEffect(() => () => edges.dispose(), [edges]);
  return (
    <group position={center}>
      <mesh renderOrder={2}>
        <boxGeometry args={size} />
        <meshStandardMaterial color={theme === 'dark' ? '#8a96aa' : '#7a8698'} transparent opacity={0.12} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={theme === 'dark' ? '#8a96aa' : '#5b6678'} transparent opacity={0.6} />
      </lineSegments>
    </group>
  );
}

/** Looks at the work from the front-right, from just far enough that its box fills the picture; again when `fit` changes. */
function Framing({ box, fit }: { box: Box3 | null; fit: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const invalidate = useThree((s) => s.invalidate);
  const framed = useRef<number | null>(null);
  useEffect(() => {
    if (!controls || !box || framed.current === fit) return;
    framed.current = fit;
    const center = new THREE.Vector3(...box.min.map((v, a) => (v + box.max[a]) / 2));
    const right = new THREE.Vector3().crossVectors(UP, FROM).normalize();
    const up = new THREE.Vector3().crossVectors(FROM, right);
    const tanV = Math.tan((camera.fov * DEG2RAD) / 2);
    let distance = 10;
    for (const x of [box.min[0], box.max[0]]) {
      for (const y of [box.min[1], box.max[1]]) {
        for (const z of [box.min[2], box.max[2]]) {
          const corner = new THREE.Vector3(x, y, z).sub(center);
          distance = Math.max(distance, corner.dot(FROM) + Math.abs(corner.dot(right)) / (tanV * aspect), corner.dot(FROM) + Math.abs(corner.dot(up)) / tanV);
        }
      }
    }
    camera.position.copy(center).addScaledVector(FROM, distance * 1.15);
    camera.near = Math.max(0.1, distance / 200);
    camera.far = distance * 60;
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
    invalidate();
  }, [box, fit, camera, controls, aspect, invalidate]);
  return null;
}
