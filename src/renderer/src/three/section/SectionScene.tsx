import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import type { Object3D, Plane, Vector3 } from 'three';
import { sectionFrame, sectionRotation } from '@core/view/section';
import type { Bounds } from '@core/types';
import { standAt, standoff } from '@/features/robot/projection';
import { SectionClipping } from './SectionClipping';
import { SectionManipulator } from './SectionManipulator';
import type { SectionControls } from './useSectionView';

export function SectionScene({ target, section, bounds }: {
  target: RefObject<Object3D | null>; section: SectionControls; bounds: Bounds;
}) {
  const { settings } = section;
  const frames = useMemo(() => settings.planes.map((plane) => sectionFrame(plane, bounds, settings.offsetMethod)), [settings.planes, bounds, settings.offsetMethod]);
  const planes = useMemo(() => frames.map((frame) => frame.clipping), [frames]);
  const active = frames[settings.activeIndex];
  return <>
    <SectionClipping target={target} planes={planes} showCap={settings.showCap} intersection={settings.mode === 'corner'} />
    {settings.showPlane && <SectionManipulator key={settings.activeIndex} origin={active.origin} orientation={active.orientation}
      offsetDirection={active.offsetDirection} offset={settings.planes[settings.activeIndex].offset} size={active.size}
      mode={section.manipulation} onOffset={(offset) => section.move({ offset })}
      onRotation={(orientation) => section.move({ rotation: sectionRotation(settings.planes[settings.activeIndex], orientation) })}
      onDragEnd={section.endMove} />}
    <LookAtSection look={section.look} planes={planes} onDone={section.didLook} />
  </>;
}

function LookAtSection({ look, planes, onDone }: { look: SectionControls['look']; planes: Plane[]; onDone(): void }) {
  const get = useThree((s) => s.get);
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3; update(): void } | null;
  const last = useRef<typeof look>(undefined);
  useLayoutEffect(() => {
    const plane = look && planes[look.index];
    if (!controls || !plane || last.current === look) return;
    last.current = look;
    const { camera, size, invalidate } = get();
    const distance = standoff(camera, controls.target, size.height);
    const target = plane.projectPoint(controls.target, controls.target.clone());
    standAt(camera, target, plane.normal.clone().negate(), distance, size.height);
    controls.target.copy(target);
    controls.update();
    invalidate();
    onDone();
  }, [look, planes, controls, get, onDone]);
  return null;
}
