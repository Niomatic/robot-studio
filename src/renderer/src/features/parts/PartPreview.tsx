import { OrbitControls } from '@react-three/drei';
import { useZoomSpeed, VIEW_MOUSE } from '@/three/viewMouse';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { boundsSize, geometryBounds } from '@core/geometry';
import { DEG2RAD } from '@core/math';
import type { SolidDerived } from '@core/solid';
import { densityOf } from '@core/templates';
import type { Bounds, ModuleDef, Vec3 } from '@core/types';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { MATERIALS, buildGeometry } from '@/three/build';
import { GroundGrid, OriginTriad, PortMarkers, StudioLights } from '@/three/Scene';
import { SCENE } from '@/three/theme';
import { EDGE_MATERIAL, useSolid } from '@/three/solidMesh';
import { DimensionOverlayTarget } from '@/three/DimensionOverlayTarget';
import { SectionScene } from '@/three/section/SectionScene';
import { SectionButton, SectionTools } from '@/three/section/SectionTools';
import { useSectionView, type SectionControls } from '@/three/section/useSectionView';
import './partPreview.css';

/**
 * Asks the CAD kernel to build the part being designed (a moment after the last change)
 * and returns the module with the kernel's measurements attached once they arrive.
 */
export function useKernelPreview(def: ModuleDef | null): { def: ModuleDef | null; measured: SolidDerived | null; error: string | null } {
  const features = def?.solid?.derived ? undefined : def?.solid?.features;
  const key = features ? JSON.stringify(features) : '';
  const [result, setResult] = useState<{ key: string; measured: SolidDerived | null; error: string | null }>({ key: '', measured: null, error: null });

  useEffect(() => {
    if (!key) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      client.call<SolidDerived>('solid.preview', { features: JSON.parse(key) }).then(
        (measured) => !stale && setResult({ key, measured, error: null }),
        (e: Error) => !stale && setResult({ key, measured: null, error: e.message }),
      );
    }, 200);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [key]);

  const current = result.key === key ? result : null;
  return useMemo(
    () => ({
      def: def && current?.measured ? { ...def, solid: { ...def.solid!, derived: current.measured } } : def,
      measured: current?.measured ?? null,
      error: current?.error ?? null,
    }),
    [def, current],
  );
}

/** The quick shape, rebuilt on every parameter change — its GPU buffers are released explicitly. */
function QuickShape({ def }: { def: ModuleDef }) {
  const built = useMemo(() => buildGeometry(def.geometry), [def]);
  useEffect(() => () => built.forEach((b) => b.geometry.dispose()), [built]);
  return (
    <>
      {built.map((m) => (
        <mesh key={m.material} geometry={m.geometry} material={MATERIALS[m.material]} />
      ))}
    </>
  );
}

/** The kernel's solid once it has arrived; the quick shape until then. */
export type PickSurface = (point: Vec3, normal: Vec3, triangle: number, mmPerPixel: number) => void;

function Body({ def, compact, theme, onPickSurface, onHoverSurface, onLeaveSurface }: { def: ModuleDef; compact: boolean; theme: 'light' | 'dark'; onPickSurface?: PickSurface; onHoverSurface?: PickSurface; onLeaveSurface?(): void }) {
  const solid = useSolid(def);
  const { viewport, camera, size } = useThree();
  const scaleAt = (point: THREE.Vector3) => viewport.getCurrentViewport(camera, point).width / size.width;
  if (!solid) return <QuickShape def={def} />;
  return (
    <>
      <mesh geometry={solid.faces.geometry} material={MATERIALS[solid.faces.material]} userData={{ dimensionOccluder: true }} onClick={onPickSurface ? (e) => {
        if (e.button !== 0 || !e.face || e.faceIndex == null || e.delta > 4) return;
        e.stopPropagation();
        onPickSurface(e.point.toArray(), e.face.normal.toArray(), e.faceIndex, scaleAt(e.point));
      } : undefined} onPointerMove={onHoverSurface ? (e) => {
        if (e.face && e.faceIndex != null && !e.buttons) {
          e.stopPropagation();
          onHoverSurface(e.point.toArray(), e.face.normal.toArray(), e.faceIndex, scaleAt(e.point));
        }
      } : undefined} onPointerOut={onLeaveSurface} />
      {compact ? <lineSegments geometry={solid.edges}><lineBasicMaterial color={SCENE[theme].sky} transparent opacity={0.3} /></lineSegments> : <lineSegments geometry={solid.edges} material={EDGE_MATERIAL} />}
    </>
  );
}

/** Frames the part whenever its overall size changes noticeably (not on every keystroke). */
interface CameraView { direction?: Vec3; request: number }

function Framing({ bounds, compact, view }: { bounds: Bounds; compact: boolean; view?: CameraView }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const invalidate = useThree((s) => s.invalidate);
  const fitAspect = useThree((s) => Math.min(1, s.size.width / Math.max(1, s.size.height)));
  const lastRequest = useRef<number | undefined>(undefined);
  const size = boundsSize(bounds);
  const radius = Math.max(15, Math.hypot(size[0], size[1], size[2]) / 2);
  const bucket = Math.round(Math.log2(radius) * 3);
  useEffect(() => {
    if (!controls || !fitAspect) return;
    const center = new THREE.Vector3((bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2, (bounds.min[2] + bounds.max[2]) / 2);
    // Resizing after an orbit keeps the current angle. Only a fresh named view sets a direction.
    const direction = view?.request !== lastRequest.current ? view?.direction : undefined;
    lastRequest.current = view?.request;
    const dir = direction ? new THREE.Vector3(...direction) : camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(1, -1.2, 0.8);
    dir.normalize();
    const fov = (camera.fov * DEG2RAD) / 2;
    const halfAngle = Math.atan(Math.tan(fov) * fitAspect);
    camera.position.copy(center).addScaledVector(dir, (radius / Math.sin(halfAngle)) * (compact ? 0.82 : 1.12));
    controls.target.copy(center);
    controls.update();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bucket, controls, compact, fitAspect, view]);
  return null;
}

/** Live 3D preview of the part being designed, with what the kernel measured. */
export function PartPreview({ module, compact = false, view, onPickSurface, sectionTool = false }: { module: ModuleDef | null; compact?: boolean; view?: CameraView; onPickSurface?: PickSurface; sectionTool?: boolean }) {
  const preview = useKernelPreview(module);
  const section = useSectionView();
  return <MeasuredPartPreview preview={preview} compact={compact} view={view} onPickSurface={onPickSurface} section={sectionTool ? section : undefined} showSectionTools={sectionTool} />;
}

export function MeasuredPartPreview({ preview, compact = false, view, onPickSurface, onHoverSurface, onLeaveSurface, onPickBackground, gridAtBase, showPorts = true, frameBounds, showMeasurements = true, section, showSectionTools, modelOverlay, children }: {
  preview: ReturnType<typeof useKernelPreview>; compact?: boolean; view?: CameraView; onPickSurface?: PickSurface; onHoverSurface?: PickSurface;
  onLeaveSurface?(): void; onPickBackground?(): void; gridAtBase?: boolean; showPorts?: boolean; frameBounds?: Bounds;
  showMeasurements?: boolean; section?: SectionControls; showSectionTools?: boolean; modelOverlay?: ReactNode; children?: ReactNode;
}) {
  const { def, error } = preview;
  const measured = def?.solid?.derived ?? preview.measured;
  const theme = useApp((s) => s.theme);
  const zoomSpeed = useZoomSpeed();
  const bounds = useMemo(() => frameBounds ?? (def ? (measured?.bounds ?? geometryBounds(def.geometry)) : null), [frameBounds, def, measured]);
  const size = bounds ? boundsSize(bounds).map((n) => Math.round(n * 10) / 10) : null;
  const density = densityOf(def?.parametric?.material ?? def?.manufacturing?.material);
  const mass = measured && density ? Math.round(measured.volume_mm3 * density * (def?.manufacturing?.fill ?? 1) * 10) / 10 : def?.mass_g;
  const gesture = useRef({ x: 0, y: 0, dragged: false });
  const dimensionOverlay = useRef<HTMLDivElement>(null);
  const body = useRef<THREE.Group>(null);

  return (
    <div className={`mech-preview${onPickSurface ? ' pick-surface' : ''}`}
      onPointerDownCapture={(e) => { if (e.isPrimary) gesture.current = { x: e.clientX, y: e.clientY, dragged: false }; else gesture.current.dragged = true; }}
      onPointerMoveCapture={(e) => { if (e.buttons && Math.hypot(e.clientX - gesture.current.x, e.clientY - gesture.current.y) > 4) gesture.current.dragged = true; }}
      onPointerCancelCapture={() => { gesture.current.dragged = true; }}
      onClickCapture={(e) => { if (gesture.current.dragged) e.stopPropagation(); }}>
      {children && <div ref={dimensionOverlay} className="cad-dimension-overlay" />}
      <Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: true }} camera={{ position: [140, -180, 120], up: [0, 0, 1], fov: 38, near: 0.5, far: 50000 }}
        onPointerMissed={onPickBackground ? (e) => { if (e.button === 0 && e.type === 'click') onPickBackground(); } : undefined}>
        <color attach="background" args={[SCENE[theme].background]} />
        <StudioLights theme={theme} />
        {!compact && !section?.settings.enabled && <group position-z={gridAtBase && bounds ? bounds.min[2] : 0}><GroundGrid size={1000} theme={theme} /></group>}
        {!compact && <OriginTriad length={size ? Math.min(20, Math.max(...size) / 4) : 20} />}
        {def && (
          <group ref={body}>
            <Body def={def} compact={compact} theme={theme} onPickSurface={onPickSurface} onHoverSurface={onHoverSurface} onLeaveSurface={onLeaveSurface} />
            {!compact && showPorts && <group userData={{ sectionCap: false }}><PortMarkers def={def} scale={Math.max(0.6, Math.min(3, (size ? Math.max(...size) : 60) / 90))} /></group>}
            {modelOverlay && <group userData={{ sectionCap: false }}>{modelOverlay}</group>}
          </group>
        )}
        {children && <DimensionOverlayTarget.Provider value={dimensionOverlay}>{children}</DimensionOverlayTarget.Provider>}
        <OrbitControls makeDefault enableDamping dampingFactor={0.14} zoomSpeed={zoomSpeed} mouseButtons={VIEW_MOUSE} />
        {bounds && <Framing bounds={bounds} compact={compact} view={view} />}
        {def && bounds && section?.settings.enabled && <SectionScene target={body} section={section} bounds={bounds} />}
      </Canvas>
      {def && bounds && section && showSectionTools && <>
        <div className="part-preview-section"><SectionButton section={section} className="btn sm" /></div>
        <SectionTools section={section} bounds={bounds} />
      </>}
      {!compact && showMeasurements && def && size && (
        <div className="preview-badge">
          <div style={{ fontWeight: 650, marginBottom: 3 }}>{def.name}</div>
          <div className="mono muted">
            {size.join(' × ')} mm
            {measured ? ` · ${Math.round(measured.volume_mm3 / 10) / 100} cm³` : ''}
            {mass !== undefined ? ` · ${mass} g` : ''}
          </div>
          <div className="muted" style={{ marginTop: 3 }}>
            {error ? <span style={{ color: 'var(--err)' }}>{error}</span> : measured ? 'Solid built by the CAD kernel' : def.solid ? 'Building the solid…' : 'Drawn from simple shapes'}
            {' · '}
            {def.ports?.length ?? 0} mate ports
          </div>
        </div>
      )}
    </div>
  );
}
