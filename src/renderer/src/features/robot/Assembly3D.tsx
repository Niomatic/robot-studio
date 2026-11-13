import { GizmoHelper, GizmoViewport, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Boxes, Magnet, MousePointerClick, Move3d, Rotate3d, Scan, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { isInside, partsIn } from '@core/assembly';
import { partWorldBounds, unionBounds } from '@core/geometry';
import { movingParts, poseAt } from '@core/joints';
import type { PartInstance, Vec3 } from '@core/types';
import { dispatch, useApp, useIssues, useLookup } from '@/state/store';
import { GroundGrid, OriginTriad, StudioLights } from '@/three/Scene';
import { Breadcrumb } from '@/features/robot/Breadcrumb';
import { CameraRig, savedView } from '@/features/robot/CameraRig';
import { GroupMover } from '@/features/robot/GroupMover';
import { JointMover } from '@/features/robot/JointMover';
import { moverFor, type Mover } from '@/features/robot/mover';
import { PartObject, type PartLook } from '@/features/robot/PartObject';

/** The robot in 3D: select parts, move what the mates and joints allow, and drill into the hierarchy. */
export function Assembly3D() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const focus = useApp((s) => s.focusAssembly);
  const mode = useApp((s) => s.transformMode);
  const snap = useApp((s) => s.snap);
  const agentTouched = useApp((s) => s.agentTouched);
  const jointPreview = useApp((s) => s.jointPreview);
  const motionShown = useApp((s) => s.motionShown);
  const pickMode = useApp((s) => s.pickMode);
  const togglePickMode = useApp((s) => s.togglePickMode);
  const select = useApp((s) => s.select);
  const selectAssembly = useApp((s) => s.selectAssembly);
  const setMode = useApp((s) => s.setTransformMode);
  const toggleSnap = useApp((s) => s.toggleSnap);
  const lookup = useLookup();
  const issues = useIssues();

  const [fitSignal, setFitSignal] = useState(0);
  const [flash, setFlash] = useState<string[]>([]);
  const primary = selection[selection.length - 1];

  // What the selection may move: a joint, a group of parts fixed together, or nothing.
  const mover = useMemo<Mover>(
    // A moment of a motion is a picture of the robot, not its pose: there is nothing to grab.
    () => (motionShown ? { kind: 'none', hint: 'Showing a moment of the motion · “Edit this moment” puts the robot in this pose so it can be changed' } : moverFor(project, lookup, selectedAssembly, primary)),
    [project, lookup, selectedAssembly, primary, motionShown],
  );
  const inAssembly = useMemo(() => new Set(selectedAssembly ? partsIn(project, selectedAssembly).map((p) => p.id) : []), [project, selectedAssembly]);
  // While a joint is dragged (its handle here, or its slider) the robot is drawn in that pose; the project is untouched.
  const preview = useMemo(() => (jointPreview ? poseAt(project, lookup, jointPreview) : null), [project, lookup, jointPreview]);
  // Where parts collide, and which parts: drawn in red so a clash is seen the moment it is made.
  const clashes = useMemo(() => issues.filter((i) => i.at && i.parts?.length), [issues]);
  const clashing = useMemo(() => new Set(clashes.flatMap((i) => i.parts!)), [clashes]);

  // What the camera frames: the sub-assembly being looked at, or the whole robot.
  const bounds = useMemo(
    () => unionBounds(project.parts.filter((p) => isInside(project, p, focus)).flatMap((p) => (lookup(p.moduleId) ? [partWorldBounds(lookup(p.moduleId)!, p)] : []))),
    [project, focus, lookup],
  );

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

  const lookOf = (part: PartInstance): PartLook =>
    !isInside(project, part, focus) ? 'ghost' : selection.includes(part.id) || inAssembly.has(part.id) ? 'selected' : flash.includes(part.id) ? 'agent' : clashing.has(part.id) ? 'problem' : 'normal';

  const draw = (part: PartInstance, origin?: Vec3) => {
    const def = lookup(part.moduleId);
    const posed = preview?.get(part.id);
    return def ? <PartObject key={part.id} part={posed ? { ...part, ...posed } : part} def={def} look={lookOf(part)} showPorts={part.id === primary} origin={origin} /> : null;
  };
  // Parts the mover carries are drawn inside it: a group fixed together, or everything beyond a joint.
  const carried = useMemo(() => (mover.kind === 'group' ? mover.ids : mover.kind === 'joint' ? new Set(movingParts(project, mover.mate)) : null), [project, mover]);
  const riding = carried ? project.parts.filter((p) => carried.has(p.id)) : [];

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
        {project.parts.filter((p) => !carried?.has(p.id)).map((p) => draw(p))}
        {mover.kind === 'group' && <GroupMover mover={mover}>{riding.map((p) => draw(p, mover.pivot))}</GroupMover>}
        {mover.kind === 'joint' && <JointMover mover={mover}>{riding.map((p) => draw(p))}</JointMover>}
        {clashes.map((issue, i) => (
          <mesh key={i} position={issue.at} renderOrder={20}>
            <sphereGeometry args={[2.4, 16, 12]} />
            <meshBasicMaterial color="#ff4d57" depthTest={false} transparent opacity={0.9} />
          </mesh>
        ))}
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
        <button className={`icon-btn ${snap ? 'on' : ''}`} title="Snap: 1 mm / 15° (joints 5°)" onClick={toggleSnap}>
          <Magnet size={16} />
        </button>
        <button className="icon-btn" title="Fit view (F)" onClick={() => setFitSignal((n) => n + 1)}>
          <Scan size={16} />
        </button>
        <button className={`icon-btn ${pickMode ? 'on' : ''}`} title="Pick faces (P): point at a made part to light up its faces, click one to see what it is and to make it a mounting point" onClick={togglePickMode}>
          <MousePointerClick size={16} />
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
        <div className="view-hint">{pickMode ? 'Picking faces · point at a made part and click a face · P leaves' : (mover.hint ?? 'Left-drag orbit · right-drag pan · scroll zoom · click a part to select')}</div>
      )}
    </div>
  );
}
