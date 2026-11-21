import { useThree } from '@react-three/fiber';
import { useEffect, type RefObject } from 'react';
import { Box3, Color, MathUtils, PerspectiveCamera, Vector3, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';

/** The picture the Home page shows of a project, in pixels (16:10). */
const W = 480;
const H = 300;
/** How much of the picture the robot may fill, so it is not cut at the edges. */
const FILL = 0.86;

let take: (() => string | null) | null = null;

/** A picture of the robot in the 3D view that is open now (a WebP data URL), or null when there is none: never in the way of going Home. */
export const takeSnapshot = (): string | null => {
  try {
    return take?.() ?? null;
  } catch (e) {
    console.warn('[robot-studio] no picture of the robot:', e);
    return null;
  }
};

/** Inside a 3D view's canvas: lets the Home page take a picture of the robot as the person leaves it (brief 102). */
export function SnapshotSource({ robot }: { robot: RefObject<Object3D | null> }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const fn = () => {
      if (!robot.current) return null;
      const image = picture(gl, scene, camera, robot.current);
      invalidate();
      return image;
    };
    take = fn;
    return () => {
      if (take === fn) take = null;
    };
  }, [gl, scene, camera, invalidate, robot]);
  return null;
}

const holdsLight = (o: Object3D): boolean => {
  let found = false;
  o.traverse((c) => {
    if ((c as { isLight?: boolean }).isLight) found = true;
  });
  return found;
};

/**
 * The robot alone — no floor, no markers, no background — seen from where the person was
 * looking and framed to fill the picture. Drawn into the view's own canvas and copied out
 * at once; the view is drawn again as it was before anything is shown on screen.
 */
function picture(gl: WebGLRenderer, scene: Scene, view: Camera, robot: Object3D): string | null {
  const box = new Box3().setFromObject(robot);
  if (box.isEmpty()) return null;
  const canvas = gl.domElement;
  const [cw, ch] = [canvas.width, canvas.height];
  // The picture is the middle of the canvas, cut to 16:10.
  const crop = cw / ch > W / H ? { w: (ch * W) / H, h: ch } : { w: cw, h: (cw * H) / W };

  const camera = new PerspectiveCamera(30, cw / ch, 1, 1);
  const centre = box.getCenter(new Vector3());
  const back = view.getWorldDirection(new Vector3()).negate();
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
  const place = (distance: number) => {
    camera.up.copy(view.up);
    camera.position.copy(centre).addScaledVector(back, distance);
    camera.near = distance / 100;
    camera.far = distance * 10;
    camera.lookAt(centre);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  // Start where the whole box surely fits, then close in until its corners fill the picture.
  let distance = box.getSize(new Vector3()).length() / Math.tan(MathUtils.degToRad(camera.fov / 2));
  for (let i = 0; i < 5; i++) {
    place(distance);
    const fill = Math.max(...corners.map((c) => {
      const p = c.clone().project(camera);
      return Math.max(Math.abs(p.x) / (crop.w / cw), Math.abs(p.y) / (crop.h / ch));
    }));
    distance *= fill / FILL;
  }
  place(distance);

  const hidden = scene.children.filter((c) => c !== robot && c.visible && !holdsLight(c));
  const background = scene.background;
  const clipping = gl.localClippingEnabled;
  const clear = { color: gl.getClearColor(new Color()), alpha: gl.getClearAlpha(), auto: gl.autoClear };
  try {
    hidden.forEach((c) => (c.visible = false));
    scene.background = null;
    gl.setClearColor(0x000000, 0);
    gl.autoClear = true;
    gl.localClippingEnabled = false;
    gl.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    out.getContext('2d')?.drawImage(canvas, (cw - crop.w) / 2, (ch - crop.h) / 2, crop.w, crop.h, 0, 0, W, H);
    return out.toDataURL('image/webp', 0.86);
  } finally {
    hidden.forEach((c) => (c.visible = true));
    scene.background = background;
    gl.localClippingEnabled = clipping;
    gl.setClearColor(clear.color, clear.alpha);
    gl.render(scene, view);
    gl.autoClear = clear.auto;
  }
}
