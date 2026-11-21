import { useThree } from '@react-three/fiber';
import { useLayoutEffect, type RefObject } from 'react';
import type { Group } from 'three';
import type { DriveFrame } from '@core/drive';
import type { Bounds, Theme } from '@core/types';
import { useApp } from '@/state/store';
import { GroundGrid, StudioLights } from '@/three/Scene';
import { RealisticStudio } from '@/three/Studio';

/** Keep the chassis centred while its pose moves, without reconfiguring the Canvas on a physics frame. */
export function DriveRoot({ robot, enabled }: { robot: RefObject<Group | null>; enabled: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const show = (frame: DriveFrame | null) => {
      const group = robot.current;
      if (!group) return;
      group.position.z = frame?.position[2] ?? 0;
      if (frame) group.quaternion.fromArray(frame.quaternion);
      else group.quaternion.identity();
      invalidate();
    };
    if (!enabled) {
      show(null);
      return;
    }
    show(useApp.getState().simFrame);
    return useApp.subscribe((state, previous) => {
      if (state.simFrame !== previous.simFrame) show(state.simFrame);
    });
  }, [enabled, invalidate, robot]);
  return null;
}

export function DriveGround({ physics, realistic, grid, theme, bounds }: { physics: boolean; realistic: boolean; grid: boolean; theme: Theme; bounds: Bounds | null }) {
  const x = useApp((s) => physics ? s.simFrame?.position[0] : undefined);
  const y = useApp((s) => physics ? s.simFrame?.position[1] : undefined);
  const slide: [number, number] | undefined = x !== undefined && y !== undefined ? [-x, -y] : undefined;
  if (realistic) return <RealisticStudio theme={theme} bounds={bounds} slide={slide} />;
  return <><StudioLights theme={theme} />{grid && <GroundGrid theme={theme} slide={slide} />}</>;
}
