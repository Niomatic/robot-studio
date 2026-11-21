import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, type RefObject } from 'react';
import type { Object3D, Plane } from 'three';
import { ClippingMaterials } from './clippingMaterials';
import { SectionCaps } from './sectionCaps';

interface SectionClippingProps {
  target: RefObject<Object3D | null>;
  planes: Plane[];
  showCap: boolean;
  capColor?: string;
  intersection?: boolean;
}

/** Scope GPU clipping and cut caps to the displayed model, leaving scene helpers outside it. */
export function SectionClipping({ target, planes, showCap, capColor = '#db8450', intersection = false }: SectionClippingProps) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const caps = useMemo(() => new SectionCaps(), [gl]);
  const clipping = useMemo(() => new ClippingMaterials((ray) => caps.hitDistance(ray)), [caps]);

  useLayoutEffect(() => {
    const previous = gl.localClippingEnabled;
    gl.localClippingEnabled = true;
    return () => {
      clipping.dispose();
      caps.dispose();
      gl.localClippingEnabled = previous;
      invalidate();
    };
  }, [gl, clipping, caps, invalidate]);

  useLayoutEffect(() => {
    clipping.setPlanes(planes, intersection);
    caps.configure(planes, intersection, showCap, capColor);
    invalidate();
  }, [clipping, caps, planes, intersection, showCap, capColor, invalidate]);

  useFrame(() => {
    if (!target.current) return;
    clipping.sync(target.current);
    caps.sync(target.current);
  });

  return <primitive object={caps.object} />;
}
