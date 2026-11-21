import { useMemo, useState } from 'react';
import { Line } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { RotateCw } from 'lucide-react';
import type { Bounds } from '@core/types';
import { ProjectedOverlay } from '@/three/ProjectedOverlay';
import { angleFrame, anglePoint, angularDrag, fittedAngle, type AngularFeature, type AngleFrame } from './angleDimension';
import { useGripPointer } from './useGripPointer';

function arc(frame: AngleFrame, degrees: number) {
  const n = Math.max(1, Math.ceil(Math.abs(degrees) / 4));
  return Array.from({ length: n + 1 }, (_, i) => anglePoint(frame, degrees * i / n));
}

export function AngleGrip({ feature, stockBounds, onChange, onDrag }: {
  feature: AngularFeature; stockBounds?: Bounds; onChange(feature: AngularFeature): void; onDrag(active: boolean): void;
}) {
  const { camera, size, gl, viewport } = useThree();
  const [pitch, setPitch] = useState(1);
  const gesture = useGripPointer(onDrag);
  const frame = useMemo(() => angleFrame(feature, stockBounds), [feature, stockBounds]);
  if (!frame) return null;
  const angle = feature.angle ?? 360, tip = anglePoint(frame, angle);
  const label = feature.op === 'revolve' ? 'Revolve angle' : 'Rotation angle';
  const marks = Array.from({ length: 24 }, (_, i) => [anglePoint(frame, i * 15, i % 3 ? .97 : .94), anglePoint(frame, i * 15)]).flat();
  function begin(event: PointerEvent) {
    if (!frame || event.button !== 0 || gesture.dragging) return;
    const mmPerPixel = viewport.getCurrentViewport(camera, tip).width / size.width;
    const increment = angularDrag(camera, gl.domElement.getBoundingClientRect(), frame, angle, event.clientX, event.clientY, mmPerPixel);
    let raw = angle, last = angle;
    gesture.start(event, (e) => {
      raw += increment(e.clientX, e.clientY);
      if (feature.op === 'revolve') raw = Math.max(.01, Math.min(360, raw));
      const next = fittedAngle(feature.op, raw, pitch);
      if (next !== last) { onChange({ ...feature, angle: next }); last = next; }
    });
  }
  const lineCommon = { depthTest: false, depthWrite: false, transparent: true, raycast: () => {}, renderOrder: 15 };
  return <>
    <Line points={arc(frame, 360)} color="#a6a3c4" opacity={.8} lineWidth={1} {...lineCommon} />
    <Line points={marks} segments color="#625090" opacity={.95} lineWidth={1} {...lineCommon} />
    {Math.abs(angle) > .000001 && <Line points={arc(frame, Math.sign(angle) * Math.min(360, Math.abs(angle)))} color="#7553bf" lineWidth={2} {...lineCommon} />}
    <Line points={[frame.center, tip]} color="#7553bf" opacity={.65} lineWidth={1} {...lineCommon} />
    <ProjectedOverlay position={tip} front>
      <div className="cad-dimension-grip cad-angular-grip" data-shown data-dragging={gesture.dragging || undefined}>
        <button className="cad-grip-button" type="button" aria-label={`Drag ${label}`} title="Drag around the axis or use arrow keys"
          onPointerDown={(e) => { e.stopPropagation(); begin(e.nativeEvent); }}
          onKeyDown={(e) => {
            const sign = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 0;
            if (!sign) return;
            e.preventDefault(); e.stopPropagation();
            const next = fittedAngle(feature.op, angle + sign * (pitch || .1), pitch);
            if (next !== angle) { onDrag(true); onChange({ ...feature, angle: next }); onDrag(false); }
          }}><RotateCw size={14}/></button>
        <span className="cad-grip-readout"><span className="cad-grip-value">{label} <b>{Number(angle.toFixed(3))}°</b></span>
          <select aria-label="Angle snap" value={pitch} onChange={(e) => setPitch(Number(e.target.value))}>
            {[1, 5, 15, 0].map((n) => <option key={n} value={n}>{n ? `${n}° snap` : 'Free angle'}</option>)}
          </select></span>
      </div>
    </ProjectedOverlay>
  </>;
}
