import { useRef, useState, type CSSProperties } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Quaternion, Raycaster, Vector3 } from 'three';
import { round, v3 } from '@core/math';
import type { Vec3 } from '@core/types';
import { ProjectedOverlay } from '@/three/ProjectedOverlay';
import { dimensionStep, snapDimension, type DimensionSnap } from './dimensionSnap';
import { axisDrag } from './dimensionProjection';
import { useGripPointer } from './useGripPointer';
import './dimensionGrip.css';

interface GripProps {
  origin: Vec3; axis: Vec3; value: number; label: string;
  snap: DimensionSnap; signed?: boolean; zeroAllowed?: boolean; offset?: Vec3; faceSize?: [number, number]; color?: string;
  selected?: boolean; alwaysShow?: boolean; onSelect?(): void;
  onChange(value: number): void; onDrag?(active: boolean): void;
}

export function DimensionGrip({ origin, axis, value, label, snap, signed, zeroAllowed, offset, faceSize, color = '#087b8c',
  selected, alwaysShow, onSelect, onChange, onDrag }: GripProps) {
  const { camera, gl, scene, size, viewport } = useThree();
  const gesture = useGripPointer(onDrag);
  const direction = v3(axis).normalize(), start = v3(origin);
  if (offset) start.add(v3(offset));
  const tip = start.clone().addScaledVector(direction, value);
  const tag = useRef<HTMLDivElement>(null);
  const initialStep = useRef(.1);
  const dragStep = gesture.dragging ? initialStep.current : null;
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const show = alwaysShow || selected || hover || focused || dragStep !== null;
  const travelStep = () => dimensionStep(snap, viewport.getCurrentViewport(camera, tip).width / size.width);
  const step = dragStep ?? travelStep();

  // The ruler is dimensioned in screen pixels. Its lines and ticks stay legible after zooming or orbiting.
  useFrame(() => {
    const node = tag.current;
    if (!node) return;
    const a = start.clone().project(camera), b = tip.clone().project(camera);
    const span = Math.hypot((b.x - a.x) * size.width / 2, (a.y - b.y) * size.height / 2);
    if (value === 0) b.copy(start).add(direction).project(camera);
    const dx = (b.x - a.x) * size.width / 2, dy = (a.y - b.y) * size.height / 2;
    const endOn = Math.abs(dx) + Math.abs(dy) < .01;
    const angle = endOn ? -Math.PI / 2 : Math.atan2(dy, dx);
    node.dataset.direction = endOn ? 'up' : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    node.style.setProperty('--ruler-angle', `${angle}rad`);
    node.style.setProperty('--ruler-span', `${span}px`);
    const pxPerMm = span / Math.max(.000001, Math.abs(value));
    const unit = dragStep ?? travelStep();
    const tickMm = unit > 0 ? unit : .1;
    const interval = tickMm * Math.max(1, 10 ** Math.ceil(Math.log10(4 / Math.max(.000001, pxPerMm * tickMm))));
    node.style.setProperty('--minor-tick', `${Math.max(2, pxPerMm * interval)}px`);
  });

  function constrained(raw: number, pitch: number) {
    const snapped = snapDimension(raw, pitch);
    return signed ? snapped : Math.max(pitch || .000001, snapped);
  }

  function begin(event: PointerEvent) {
    if (event.button !== 0 || gesture.dragging) return;
    onSelect?.();
    const mmPerPixel = viewport.getCurrentViewport(camera, tip).width / size.width;
    const pitch = dimensionStep(snap, mmPerPixel);
    const distance = axisDrag(camera, gl.domElement.getBoundingClientRect(), tip, direction, event.clientX, event.clientY, mmPerPixel);
    initialStep.current = pitch;
    let changed = value;
    gesture.start(event, (e) => {
      const raw = value + distance(e.clientX, e.clientY);
      const next = constrained(raw, pitch);
      if ((zeroAllowed || next !== 0) && next !== changed) { changed = next; onChange(next); }
    });
  }

  const rulerLabel = label.endsWith(' face') ? label.slice(1, 2) : label;
  return <>
    {faceSize && <mesh position={tip} quaternion={new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), direction)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        // The opaque stock can cover even a front-facing face of a buried cutter.
        const ray = new Raycaster(e.ray.origin, e.ray.direction, 0, Math.max(0, e.distance - .0001));
        let behindStock = false;
        scene.traverseVisible((node) => {
          if (!behindStock && node.userData.dimensionOccluder) behindStock = ray.intersectObject(node, false).length > 0;
        });
        if (behindStock) return;
        e.stopPropagation(); begin(e.nativeEvent);
      }}>
      <planeGeometry args={faceSize}/><meshBasicMaterial colorWrite={false} depthWrite={false} />
    </mesh>}
    <ProjectedOverlay position={tip} front={!!show}>
      <div ref={tag} className="cad-dimension-grip" data-shown={show || undefined} data-dragging={dragStep !== null || undefined}
        data-snap={step > 0 ? `${step} mm snap` : 'Free'} style={{ '--grip-color': color } as CSSProperties}>
        {show && <div className="cad-grip-projection" aria-hidden="true"><i className="cad-grip-ruler" /></div>}
        <button type="button" className="cad-grip-button" aria-label={`Drag ${label}`} title={`Drag ${label.toLowerCase()} or use arrow keys`}
          onPointerDown={(e) => { e.stopPropagation(); begin(e.nativeEvent); }}
          onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            const sign = ['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowDown', 'ArrowLeft'].includes(e.key) ? -1 : 0;
            if (!sign) return;
            e.preventDefault(); e.stopPropagation(); onSelect?.();
            const pitch = travelStep() || .1;
            onDrag?.(true);
            let next = constrained(value + sign * pitch, pitch);
            if (signed && !zeroAllowed && next === 0) next = sign * pitch;
            if (next !== value) onChange(next);
            onDrag?.(false);
          }}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.2 8h11.6M5.2 5 2.2 8l3 3m5.6-6 3 3-3 3"/></svg>
        </button>
        {show && <span className="cad-grip-readout"><span className="cad-grip-value">{rulerLabel} <b>{round(value, 4)} mm</b></span>
          {dragStep !== null && <small>{dragStep ? `${dragStep} mm snap` : 'Free'}</small>}</span>}
      </div>
    </ProjectedOverlay>
  </>;
}
