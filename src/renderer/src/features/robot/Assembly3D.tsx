import { GizmoHelper, GizmoViewport, OrbitControls } from '@react-three/drei';
import { VIEW_MOUSE } from '@/three/viewMouse';
import { Canvas } from '@react-three/fiber';
import { Boxes } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { isInside, partsIn } from '@core/assembly';
import { partWorldBounds, unionBounds } from '@core/geometry';
import { groupOf } from '@core/groups';
import { movingParts, poseAt } from '@core/joints';
import { isRouted, routeLine, routeWorld } from '@core/routes';
import { wireLook } from '@core/wires';
import type { GroupView, PartInstance, Vec3 } from '@core/types';
import type { Group } from 'three';
import { SnapshotSource } from '@/features/home/snapshot';
import { useApp, useIssues, useLookup } from '@/state/store';
import { drawn, type PartLook } from '@/three/display';
import { GroundGrid, OriginTriad, StudioLights } from '@/three/Scene';
import { RealisticStudio, ViewRender } from '@/three/Studio';
import { SCENE, STUDIO } from '@/three/theme';
import { DetailsPanel } from '@/features/details/DetailsPanel';
import { Breadcrumb } from '@/features/robot/Breadcrumb';
import { useWireShapes } from '@/features/robot/useWireShapes';
import { Wires, type WireDrawn } from '@/features/robot/Wires';
import { CameraRig, savedView } from '@/features/robot/CameraRig';
import { GroupMover } from '@/features/robot/GroupMover';
import { JointMover } from '@/features/robot/JointMover';
import { KeysSheet } from '@/features/robot/keys/KeysSheet';
import { ViewKeys } from '@/features/robot/keys/ViewKeys';
import { moverFor, type Mover } from '@/features/robot/mover';
import { PartObject } from '@/features/robot/PartObject';
import { FOV } from '@/features/robot/projection';
import { RobotDock } from '@/features/robot/RobotDock';
import { RobotMenu, openRobotMenu } from '@/features/robot/RobotMenu';
import { ViewOffset } from '@/features/robot/ViewOffset';

/** What the outline floating over the view covers on the left, in pixels: its width plus the gap to the window's edge. */
const OUTLINE = 272 + 12;

/**
 * The robot in 3D: select parts, move what the mates and joints allow, and drill into the hierarchy.
 * `bare` leaves its own tools out (another place brings its own); `right` is what that place's panel covers.
 * The Details panel lies over the view and never shifts it (brief 129): what is selected must not make the picture jump.
 */
export function Assembly3D({ bare = false, right }: { bare?: boolean; right?: number } = {}) {
  const project = useApp((s) => s.project)!;
  const workspace = useApp((s) => s.workspace);
  const theme = useApp((s) => s.theme);
  const selection = useApp((s) => s.selection);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const focus = useApp((s) => s.focusAssembly);
  const agentTouched = useApp((s) => s.agentTouched);
  const jointPreview = useApp((s) => s.jointPreview);
  const motionShown = useApp((s) => s.motionShown);
  const sim = useApp((s) => s.simFrame);
  const groupView = useApp((s) => s.groupView);
  // How the robot is drawn (brief 135): the projection is the camera's, the display style the materials' and the lights'.
  const { projection, display } = useApp((s) => s.robotView);
  const realistic = display === 'realistic';
  const select = useApp((s) => s.select);
  const selectAssembly = useApp((s) => s.selectAssembly);
  const lookup = useLookup();
  const issues = useIssues();

  const [fitSignal, setFitSignal] = useState(0);
  // The robot itself (parts and wires), for the picture the Home page keeps of it.
  const robot = useRef<Group>(null);
  const [flash, setFlash] = useState<string[]>([]);
  const primary = selection[selection.length - 1];

  // What the selection may move: a joint, a group of parts fixed together, or nothing.
  const mover = useMemo<Mover>(
    // A moment of a motion is a picture of the robot, not its pose: there is nothing to grab.
    () =>
      sim
        ? { kind: 'none', hint: 'Physics is on: the robot is where the simulation puts it' }
        : motionShown
          ? { kind: 'none', hint: 'Showing a moment of the motion · “Edit this moment” puts the robot in this pose so it can be changed' }
          : moverFor(project, lookup, selectedAssembly, primary),
    [project, lookup, selectedAssembly, primary, motionShown, !!sim],
  );
  const inAssembly = useMemo(() => new Set(selectedAssembly ? partsIn(project, selectedAssembly).map((p) => p.id) : []), [project, selectedAssembly]);
  // While a joint is dragged (its handle here, or its slider) the robot is drawn in that pose; the project is untouched.
  // With physics on, the joints are where the engine has them — which is not always where they were asked to go.
  const posed = sim?.joints ?? jointPreview;
  const preview = useMemo(() => (posed ? poseAt(project, lookup, posed) : null), [project, lookup, posed]);
  // The wires as they lie: laid once the pose is still, and carried along by their ties while it changes.
  const lying = useWireShapes(project, posed ?? null, preview);
  // Where parts collide, and which parts: drawn in red so a clash is seen the moment it is made.
  const clashes = useMemo(() => issues.filter((i) => i.at && i.parts?.length), [issues]);
  const clashing = useMemo(() => new Set(clashes.flatMap((i) => i.parts!)), [clashes]);

  // What the camera frames: the sub-assembly being looked at, or the whole robot.
  const bounds = useMemo(
    () => unionBounds(project.parts.filter((p) => isInside(project, p, focus)).flatMap((p) => (lookup(p.moduleId) ? [partWorldBounds(lookup(p.moduleId)!, p)] : []))),
    [project, focus, lookup],
  );

  useEffect(() => {
    // Only for what is left of the flash: a view opened later must not flash an old change again.
    const left = 1500 - (Date.now() - agentTouched.at);
    if (!agentTouched.ids.length || left <= 0) return;
    setFlash(agentTouched.ids);
    const t = window.setTimeout(() => setFlash([]), left);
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

  // A selected part is always drawn as selected, also in a see-through group: what was picked in the tree can be found.
  const lookOf = (part: PartInstance, view: GroupView | undefined): PartLook =>
    !isInside(project, part, focus)
      ? 'ghost'
      : selection.includes(part.id) || inAssembly.has(part.id)
        ? 'selected'
        : view === 'faded'
          ? 'faded'
          : flash.includes(part.id)
            ? 'agent'
            : clashing.has(part.id)
              ? 'problem'
              : 'normal';

  const draw = (part: PartInstance, origin?: Vec3) => {
    const def = lookup(part.moduleId);
    if (!def) return null;
    // How the person asked this part's standard group to be drawn (brief 48); a hidden group is not drawn at all.
    const view = groupView[groupOf(part, def)];
    if (view === 'hidden') return null;
    // The wires are drawn all at once, as one mesh (see `wires` below).
    if (part.route) return null;
    const posed = preview?.get(part.id);
    const look = lookOf(part, view);
    return <PartObject key={part.id} part={posed ? { ...part, ...posed } : part} def={def} look={look} style={drawn(display, look, theme)} showPorts={part.id === primary} origin={origin} />;
  };
  // Every wire that is shown: as it lies; until that is known, along the line through its ties where the parts stand right now.
  const wires = useMemo(
    () =>
      project.parts.flatMap((part): WireDrawn[] => {
        const def = lookup(part.moduleId);
        const view = def && groupView[groupOf(part, def)];
        if (!def || !isRouted(part) || part.visible === false || view === 'hidden') return [];
        const look = wireLook(def);
        const path = lying[part.id] ?? routeLine(routeWorld(project, lookup, part, (id) => preview?.get(id)), look.bend).samples.flat();
        return path.length >= 6 ? [{ id: part.id, path, radius: look.diameter / 2, color: look.color, look: lookOf(part, view) }] : [];
      }),
    // lookOf reads exactly these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, lookup, groupView, lying, preview, focus, selection, inAssembly, flash, clashing],
  );
  // Parts the mover carries are drawn inside it: a group fixed together, or everything beyond a joint.
  const carried = useMemo(() => (mover.kind === 'group' ? mover.ids : mover.kind === 'joint' ? new Set(movingParts(project, mover.mate)) : null), [project, mover]);
  const riding = carried ? project.parts.filter((p) => carried.has(p.id)) : [];
  const scene = realistic ? STUDIO[theme] : SCENE[theme];

  return (
    <div className="view">
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        shadows={realistic ? 'percentage' : false}
        camera={{ position: savedView.position.toArray(), up: [0, 0, 1], fov: FOV, near: 1, far: 100000 }}
        onPointerMissed={(e) => {
          // A right-click on nothing asks for the view's own menu and leaves the selection as it is.
          if (e.type === 'contextmenu') return bare ? undefined : openRobotMenu(e.clientX, e.clientY, { view: true });
          select([]);
          selectAssembly(null);
        }}
      >
        <color attach="background" args={[scene.background]} />
        {/* Realistic is a studio of its own — its lights, its floor — and no drawing aids. */}
        {realistic ? <RealisticStudio theme={theme} bounds={bounds} slide={sim ? [-sim.position[0], -sim.position[1]] : undefined} /> : <StudioLights theme={theme} />}
        {/* A simulated robot is kept in the middle: the ground slides away under it instead. */}
        {!realistic && <GroundGrid theme={theme} slide={sim ? [-sim.position[0], -sim.position[1]] : undefined} />}
        {!sim && !realistic && <OriginTriad />}
        <SnapshotSource robot={robot} />
        <group ref={robot} position={sim ? [0, 0, sim.position[2]] : [0, 0, 0]} quaternion={sim ? sim.quaternion : [0, 0, 0, 1]}>
          {project.parts.filter((p) => !carried?.has(p.id)).map((p) => draw(p))}
          <Wires wires={wires} styleOf={(look) => drawn(display, look, theme)} onPick={(id, add) => select([id], add)} onMenu={(id, x, y) => openRobotMenu(x, y, { part: id })} />
          {mover.kind === 'group' && <GroupMover mover={mover}>{riding.map((p) => draw(p, mover.pivot))}</GroupMover>}
          {mover.kind === 'joint' && <JointMover mover={mover}>{riding.map((p) => draw(p))}</JointMover>}
        </group>
        {clashes.map((issue, i) => (
          <mesh key={i} position={issue.at} renderOrder={20}>
            <sphereGeometry args={[2.4, 16, 12]} />
            <meshBasicMaterial color="#ff4d57" depthTest={false} transparent opacity={0.9} />
          </mesh>
        ))}
        <OrbitControls makeDefault enableDamping dampingFactor={0.14} zoomSpeed={0.9} mouseButtons={VIEW_MOUSE} />
        <CameraRig bounds={bounds} fitSignal={fitSignal} projection={projection} />
        <ViewKeys />
        <ViewRender realistic={realistic} />
        <ViewOffset left={workspace === 'assembly' ? OUTLINE : 0} right={right ?? 0} />
        <GizmoHelper alignment="bottom-left" renderPriority={2} margin={[workspace === 'assembly' ? OUTLINE + 56 : 68, 68]}>
          <GizmoViewport axisColors={['#ff6b6b', '#51cf66', '#4c8dff']} labelColor="#0b0d11" />
        </GizmoHelper>
      </Canvas>

      {!bare && <Breadcrumb />}

      {project.parts.length === 0 && (
        <div className="empty">
          <div className="box">
            <div className="ico">
              <Boxes size={26} />
            </div>
            <h3>Your robot starts here</h3>
            <p>“Add part” on the left brings in motors, bearings, controllers and structure — or connect an AI agent to the built-in MCP server and ask it to build the robot.</p>
          </div>
        </div>
      )}
      {!bare && <RobotDock mover={mover} onFit={() => setFitSignal((n) => n + 1)} />}
      {!bare && <DetailsPanel />}
      {!bare && <RobotMenu />}
      {!bare && <KeysSheet />}
    </div>
  );
}
