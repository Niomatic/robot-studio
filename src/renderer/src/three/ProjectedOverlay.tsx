import { useContext, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { Vec3 } from '@core/types';
import { DimensionOverlayTarget } from './DimensionOverlayTarget';

/** A constant-pixel control centred on a model point in the CAD overlay. */
export function ProjectedOverlay({ position, front, children }: { position: Vector3 | Vec3; front?: boolean; children: ReactNode }) {
  const { camera, size, gl, invalidate } = useThree();
  const overlay = useContext(DimensionOverlayTarget);
  const host = useRef<HTMLDivElement>(null), content = useRef<Root>(null);
  const point = useRef(new Vector3());
  function project(node: HTMLDivElement) {
    const p = point.current;
    if (position instanceof Vector3) p.copy(position);
    else p.fromArray(position);
    const distance = camera.position.distanceTo(p);
    p.project(camera);
    node.hidden = p.z < -1 || p.z > 1;
    node.style.transform = `translate3d(${(1 + p.x) * size.width / 2}px,${(1 - p.y) * size.height / 2}px,0) translate(-50%,-50%)`;
    node.style.zIndex = String((front ? 20000 : 10000) - Math.round(100 * Math.log2(Math.max(.001, distance))));
  }
  useLayoutEffect(() => {
    const target = overlay?.current ?? gl.domElement.parentElement;
    if (!target) return;
    // StrictMode may remount effects before an old DOM root can unmount. Each root owns its own node.
    const node = document.createElement('div');
    node.style.cssText = 'position:absolute;top:0;left:0;width:max-content;pointer-events:none;';
    target.appendChild(node);
    host.current = node;
    const root = createRoot(node);
    content.current = root;
    return () => {
      content.current = null;
      host.current = null;
      node.remove();
      queueMicrotask(() => root.unmount());
    };
  }, [overlay, gl]);
  useLayoutEffect(() => {
    if (host.current) project(host.current);
    content.current?.render(children);
    const frame = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(frame);
  });
  useFrame(() => { if (host.current) project(host.current); });
  return null;
}
