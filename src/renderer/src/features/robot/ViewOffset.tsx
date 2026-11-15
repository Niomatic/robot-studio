import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import type { ViewCamera } from '@/features/robot/projection';

/**
 * Panels float over the 3D view, so the middle of the canvas is not the middle of what
 * can be seen. This shifts the picture: the scene's centre sits in the middle of the
 * area the panels leave free (`left` and `right` are what they cover, in pixels).
 */
export function ViewOffset({ left, right }: { left: number; right: number }) {
  const camera = useThree((s) => s.camera) as ViewCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const shift = (left - right) / 2;
    if (shift) camera.setViewOffset(size.width, size.height, -shift, 0, size.width, size.height);
    else camera.clearViewOffset();
    invalidate();
  }, [camera, size.width, size.height, left, right, invalidate]);
  return null;
}
