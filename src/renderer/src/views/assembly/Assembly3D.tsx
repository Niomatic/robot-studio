import { GizmoHelper, GizmoViewport, OrbitControls, TransformControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Boxes, Magnet, Move3d, Rotate3d, Scan, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { isInside, partsIn } from '@core/assembly';
import { partWorldBounds, unionBounds } from '@core/geometry';
import { poseAt } from '@core/joints';
import { DEG2RAD, RAD2DEG, round } from '@core/math';
import type { Bounds, PartInstance, Vec3 } from '@core/types';
import { dispatch, useApp, useIssues, useLookup } from '../../store';
import { GroundGrid, OriginTriad, StudioLights } from '../../three/Scene';
import { Breadcrumb } from './Breadcrumb';
import { CameraRig, savedView } from './CameraRig';
import { PartObject, type PartLook } from './PartObject';

const deg = (rad: number) => round(rad * RAD2DEG, 2);

/** The robot in 3D: select and move parts, or a whole sub-assembly, and drill into the hierarchy. */
export function Assembly3D() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const focus = useApp((s) => s.focusAssembly);
  const mode = useApp((s) => s.transformMode);
  const snap = useApp((s) => s.snap);
  const agentTouched = useApp((s) => s.agentTouched);
  const select = useApp((s) => s.select);
  const selectAssembly = useApp((s) => s.selectAssembly);
  const setMode = useApp((s) => s.setTransformMode);
  const toggleSnap = useApp((s) => s.toggleSnap);
  const lookup = useLookup();
  const jointPreview = useApp((s) => s.jointPreview);
  // While a joint slider is dragged the robot is drawn in that pose; the project is untouched.
  const preview = useMemo(() => (jointPreview ? poseAt(project, lookup, jointPreview) : null), [project, lookup, jointPreview]);
  const issues = useIssues();
  // Where parts collide, and which parts: drawn in red so a clash is seen the moment it is made.
  const clashes = useMemo(() => issues.filter((i) => i.at && i.parts?.length), [issues]);
  const clashing = useMemo(() => new Set(clashes.flatMap((i) => i.parts!)), [clashes]);

  const objects = useRef(new Map<string, THREE.Group>());
  const register = useMemo(
    () => (id: string, obj: THREE.Group | null) => {
      if (obj) objects.current.set(id, obj);
      else objects.current.delete(id);
    },
    [],
  );

  const [fitSignal, setFitSignal] = useState(0);
  const [flash, setFlash] = useState<string[]>([]);
  const [partTarget, setPartTarget] = useState<THREE.Group | null>(null);
  const [groupTarget, setGroupTarget] = useState<THREE.Group | null>(null);

  const primary = selection[selection.length - 1];
  const primaryPart = project.parts.find((p) => p.id === primary);

  const boundsOf = (parts: PartInstance[]): Bounds | null =>
    unionBounds(
      parts.flatMap((part) => {
        const def = lookup(part.moduleId);
        return def ? [partWorldBounds(def, part)] : [];
      }),
    );

  /** Parts of the sub-assembly selected as a whole, and the point its gizmo sits at. */
  const group = useMemo(() => {
    const parts = selectedAssembly ? partsIn(project, selectedAssembly) : [];
    const b = boundsOf(parts);
    const centre: Vec3 | null = b ? [round((b.min[0] + b.max[0]) / 2, 2), round((b.min[1] + b.max[1]) / 2, 2), round((b.min[2] + b.max[2]) / 2, 2)] : null;
    return { ids: new Set(parts.map((p) => p.id)), parts, centre };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.parts, project.assemblies, selectedAssembly, lookup]);

  // What the camera frames: the sub-assembly being looked at, or the whole robot.
  const bounds = useMemo(
    () => boundsOf(project.parts.filter((p) => isInside(project, p, focus))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.parts, project.assemblies, focus, lookup],
  );

  useEffect(() => {
    setPartTarget(primary && !primaryPart?.locked ? (objects.current.get(primary) ?? null) : null);
  }, [primary, primaryPart?.locked, project.parts.length]);

  useEffect(() => {
    if (!agentTouched.ids.length) return;
    setFlash(agentTouched.ids);
    const t = window.setTimeout(() => setFlash([]), 1500);
    return () => window.clearTimeout(t);
  }, [agentTouched]);

  useEffect(() => {
    const onFit = () => setFitSignal((n) => n + 1);
    window.addEventListener('rs:fit', onFit);
    return () => window.removeEventListener('rs:fit', onFit);
  }, []);

  // Opening or leaving a sub-assembly re-frames the view (but not the first render: the camera is remembered).
  const lastFocus = useRef(focus);
  useEffect(() => {
    if (lastFocus.current === focus) return;
    lastFocus.current = focus;
    setFitSignal((n) => n + 1);
  }, [focus]);

  const commit = () => {
    if (groupTarget && selectedAssembly && group.centre) {
      const { position: p, rotation: r } = groupTarget;
      const c = group.centre;
      void dispatch({ type: 'assembly.transform', id: selectedAssembly, pivot: c, rotate: [deg(r.x), deg(r.y), deg(r.z)], translate: [round(p.x - c[0], 2), round(p.y - c[1], 2), round(p.z - c[2], 2)] });
    } else if (partTarget && primary) {
      const { position: p, rotation: r } = partTarget;
      void dispatch({ type: 'part.update', id: primary, patch: { position: [round(p.x, 2), round(p.y, 2), round(p.z, 2)], rotation: [deg(r.x), deg(r.y), deg(r.z)] } });
    }
  };

  const lookOf = (part: PartInstance): PartLook =>
    !isInside(project, part, focus) ? 'ghost' : selection.includes(part.id) || group.ids.has(part.id) ? 'selected' : flash.includes(part.id) ? 'agent' : clashing.has(part.id) ? 'problem' : 'normal';

  const draw = (part: PartInstance, origin?: Vec3) => {
    const def = lookup(part.moduleId);
    const posed = preview?.get(part.id);
    return def ? <PartObject key={part.id} part={posed ? { ...part, ...posed } : part} def={def} look={lookOf(part)} showPorts={part.id === primary} origin={origin} register={register} /> : null;
  };

  const gizmo = group.centre ? groupTarget : partTarget;
  const assemblyName = project.assemblies.find((a) => a.id === selectedAssembly)?.name;

  return (
    <div className="view">
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{ position: savedView.position.toArray(), up: [0, 0, 1], fov: 38, near: 1, far: 100000 }}
        onPointerMissed={() => {
          select([]);
          selectAssembly(null);
        }}
      >
        <color attach="background" args={['#0b0d11']} />
        <StudioLights />
        <GroundGrid />
        <OriginTriad />
        {project.parts.filter((p) => !group.ids.has(p.id)).map((p) => draw(p))}
        {/* A sub-assembly selected as a whole is drawn inside one group, so the gizmo moves it live.
            The key resets the group once the move has been committed and the parts have new positions. */}
        {group.centre && (
          <group key={`${selectedAssembly}:${group.centre.join(',')}`} ref={setGroupTarget} position={group.centre}>
            {group.parts.map((p) => draw(p, group.centre!))}
          </group>
        )}
        {clashes.map((issue, i) => (
          <mesh key={i} position={issue.at} renderOrder={20}>
            <sphereGeometry args={[2.4, 16, 12]} />
            <meshBasicMaterial color="#ff4d57" depthTest={false} transparent opacity={0.9} />
          </mesh>
        ))}
        {gizmo && (
          <TransformControls
            object={gizmo}
            mode={mode}
            size={0.85}
            space={mode === 'rotate' ? 'local' : 'world'}
            translationSnap={snap ? 1 : null}
            rotationSnap={snap ? 15 * DEG2RAD : null}
            onMouseUp={commit}
          />
        )}
        <OrbitControls makeDefault enableDamping dampingFactor={0.14} zoomSpeed={0.9} />
        <CameraRig bounds={bounds} fitSignal={fitSignal} />
        <GizmoHelper alignment="bottom-right" margin={[62, 62]}>
          <GizmoViewport axisColors={['#ff6b6b', '#51cf66', '#4c8dff']} labelColor="#0b0d11" />
        </GizmoHelper>
      </Canvas>

      <div className="view-toolbar">
        <button className={`icon-btn ${mode === 'translate' ? 'on' : ''}`} title="Move (W)" onClick={() => setMode('translate')}>
          <Move3d size={16} />
        </button>
        <button className={`icon-btn ${mode === 'rotate' ? 'on' : ''}`} title="Rotate (E)" onClick={() => setMode('rotate')}>
          <Rotate3d size={16} />
        </button>
        <div className="sep" />
        <button className={`icon-btn ${snap ? 'on' : ''}`} title="Snap: 1 mm / 15°" onClick={toggleSnap}>
          <Magnet size={16} />
        </button>
        <button className="icon-btn" title="Fit view (F)" onClick={() => setFitSignal((n) => n + 1)}>
          <Scan size={16} />
        </button>
        <div className="sep" />
        <button className="icon-btn" title="Delete selected parts (Del)" disabled={!selection.length} onClick={() => void dispatch({ type: 'part.remove', ids: selection })}>
          <Trash2 size={16} />
        </button>
      </div>

      <Breadcrumb />

      {project.parts.length === 0 ? (
        <div className="empty">
          <div className="box">
            <div className="ico">
              <Boxes size={26} />
            </div>
            <h3>Your robot starts here</h3>
            <p>Add motors, bearings, controllers and structure from the library on the left — or connect an AI agent to the built-in MCP server and ask it to build the assembly.</p>
          </div>
        </div>
      ) : (
        <div className="view-hint">
          {assemblyName ? (
            <>
              <b>{assemblyName}</b> selected · drag the gizmo to {mode === 'translate' ? 'move' : 'rotate'} the whole sub-assembly
            </>
          ) : primaryPart ? (
            <>
              <b>{primaryPart.id}</b> selected · drag the gizmo to {mode === 'translate' ? 'move' : 'rotate'} · coloured dots are mate ports
            </>
          ) : (
            <>Left-drag orbit · right-drag pan · scroll zoom · click a part to select</>
          )}
        </div>
      )}
    </div>
  );
}
