import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, SphereGeometry, Vector3, type Camera } from 'three';
import { flowLanes } from '@core/flow';
import { kinematics } from '@core/joints';
import { motionDuration } from '@core/motion';
import { pathAt, tracePaths, traceTips, traceWindow } from '@core/motionTrace';
import type { Motion, Vec3 } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { ribbonIndex, writeRibbon } from './traceRibbon';

/** Points along one trail. */
const POINTS = 80;
/** Samples of a whole run of the motion, from which every moment is read. */
const SAMPLES = 180;
/** Width of the line of light and of the glow round it at its head, and the dot at its head: px on the screen, at any zoom. */
const CORE = 3;
const GLOW = 13;
const HEAD = 4.5;

/** What the Motion place says of the moment it shows: read by the trail on every frame it draws. */
export interface TraceClock {
  time: number;
  /** The motion is shown (played, or a moment of it): the trail is drawn only then. */
  watching: boolean;
}

/** A ribbon made once and written in place on every frame. */
function ribbon(opacity: number, order: number): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(POINTS * 6), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(POINTS * 8), 4));
  geometry.setIndex(ribbonIndex(POINTS));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, depthTest: false, side: DoubleSide }));
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}

/** How many mm one pixel of the screen is at `at`: so a trail is as wide on the screen near or far, zoomed in or out. */
function mmPerPixel(camera: Camera, at: Vector3, height: number): number {
  if (camera instanceof OrthographicCamera) return (camera.top - camera.bottom) / camera.zoom / height;
  const fov = camera instanceof PerspectiveCamera ? camera.fov : 50;
  return (camera.position.distanceTo(at) * 2 * Math.tan((fov * Math.PI) / 360)) / height;
}

/** The colour of a CSS custom property of the page, for the scene. */
const cssColor = (name: string): number[] => new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#5b95ff').toArray();

/**
 * The trace of a motion (brief 199): behind the tip of every limb the motion moves, a thin
 * streak of light that dies away behind it — the path the foot or hand takes, drawn while
 * the motion plays or a moment of it is shown. A trail has the colour of the lane its limb
 * acts on in the sequencer; a dot of light marks where the tip is now.
 */
export function MotionTrace({ motion, clock }: { motion: Motion; clock: RefObject<TraceClock> }) {
  const project = useApp((s) => s.project)!;
  const theme = useApp((s) => s.theme);
  const lookup = useLookup();
  const duration = motionDuration(motion);

  const trails = useMemo(() => {
    const kin = kinematics(project);
    const tips = traceTips(project, lookup, motion, kin);
    const paths = tracePaths(project, lookup, motion, tips, SAMPLES, kin);
    // A trail has the colour of the lane that drives its limb, as the sequencer draws it.
    const lanes = flowLanes(motion).map((lane) => new Set(lane.steps.flatMap((k) => motion.flow!.steps[k].joints ?? [])));
    return tips.map((tip, i) => {
      const chain = new Set(kin.carriers(tip.part).map((n) => kin.joints[n].id));
      const lane = lanes.findIndex((joints) => [...joints].some((j) => chain.has(j)));
      return { path: paths[i], lane: lane >= 0 ? lane : i };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.parts, project.mates, lookup, motion]);

  const drawn = useMemo(() => {
    const group = new Group();
    const items = trails.map(() => {
      const glow = ribbon(0.5, 30);
      const core = ribbon(1, 31);
      const head = new Mesh(new SphereGeometry(1, 16, 12), new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
      head.renderOrder = 32;
      head.raycast = () => undefined;
      group.add(glow, core, head);
      return { glow, core, head };
    });
    return { group, items };
  }, [trails]);
  useEffect(
    () => () => {
      for (const { glow, core, head } of drawn.items)
        for (const mesh of [glow, core, head]) {
          mesh.geometry.dispose();
          (mesh.material as MeshBasicMaterial).dispose();
        }
    },
    [drawn],
  );

  // The lanes' colours as the theme draws them: read on a frame, once the page wears the theme.
  const palette = useRef<{ theme: string; trails: unknown; colours: number[][]; cores: number[][] } | null>(null);
  const points = useMemo(() => Array.from({ length: POINTS }, (): Vec3 => [0, 0, 0]), []);

  const middle = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const now = clock.current;
    const shown = !!now?.watching && duration > 0;
    drawn.group.visible = shown;
    if (!shown) return;
    if (palette.current?.theme !== theme || palette.current.trails !== trails) {
      const colours = trails.map((t) => cssColor(`--lane-${(t.lane % 6) + 1}`));
      // On the dark ground the line itself is white-hot inside its coloured glow, as a streak of light is; on the light one it keeps its colour.
      palette.current = { theme, trails, colours, cores: colours.map((c) => (theme === 'dark' ? c.map((x) => x + (1 - x) * 0.5) : c)) };
    }
    const { colours, cores } = palette.current;
    const eye: Vec3 = [camera.position.x, camera.position.y, camera.position.z];
    const span = traceWindow(duration, motion.loop, now.time);
    drawn.items.forEach(({ glow, core, head }, i) => {
      const { path } = trails[i];
      for (let k = 0; k < POINTS; k++) {
        const p = pathAt(path, duration, now.time - span + (span * k) / (POINTS - 1), motion.loop);
        points[k][0] = p[0];
        points[k][1] = p[1];
        points[k][2] = p[2];
      }
      const px = mmPerPixel(camera, middle.set(...points[POINTS - 1]), size.height);
      for (const [mesh, width, alpha, rgb] of [[glow, GLOW * px, 0.8, colours[i]], [core, CORE * px, 1, cores[i]]] as const) {
        const position = mesh.geometry.getAttribute('position') as BufferAttribute;
        const color = mesh.geometry.getAttribute('color') as BufferAttribute;
        writeRibbon(points, eye, width, rgb, alpha, position.array as Float32Array, color.array as Float32Array);
        position.needsUpdate = true;
        color.needsUpdate = true;
      }
      head.position.set(...points[POINTS - 1]);
      head.scale.setScalar(HEAD * px);
      (head.material as MeshBasicMaterial).color.setRGB(cores[i][0], cores[i][1], cores[i][2]);
    });
  });

  return <primitive object={drawn.group} />;
}
