import { GizmoHelper, GizmoViewport, OrbitControls } from '@react-three/drei';
import { useZoomSpeed, VIEW_MOUSE } from '@/three/viewMouse';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { Boxes } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { partIdsInside, partsIn, subtreeIds } from '@core/assembly';
import { boardCarriers } from '@core/boardModule';
import { geometryBounds, partWorldBounds, unionBounds } from '@core/geometry';
import { groupOf } from '@core/groups';
import { movingParts } from '@core/joints';
import { isRouted } from '@core/routes';
import type { Bounds, PartInstance, Vec3 } from '@core/types';
import { Matrix4, type Group } from 'three';
import { v3 } from '@core/math';
import { viewKey } from '@core/windows';
import { SnapshotSource } from '@/features/home/snapshot';
import { useApp, useIssues, useLookup } from '@/state/store';
import { drawn, type PartLook } from '@/three/display';
import { OriginTriad } from '@/three/Scene';
import { knownFace } from '@/three/topology';
import { SectionScene } from '@/three/section/SectionScene';
import { SectionTools } from '@/three/section/SectionTools';
import { useSectionView } from '@/three/section/useSectionView';
import { ViewRender } from '@/three/Studio';
import { SCENE, STUDIO } from '@/three/theme';
import { DetailsPanel } from '@/features/details/DetailsPanel';
import { batched, type Shown } from '@/features/robot/batch/batches';
import { PartBatch } from '@/features/robot/batch/PartBatch';
import { Breadcrumb } from '@/features/robot/Breadcrumb';
import { CameraRig, savedView } from '@/features/robot/CameraRig';
import { CameraPoseSync } from '@/features/robot/cube/cameraPose';
import { ViewSelector } from '@/features/robot/cube/ViewSelector';
import { GroupMover } from '@/features/robot/GroupMover';
import { JointMover } from '@/features/robot/JointMover';
import { KeysSheet } from '@/features/robot/keys/KeysSheet';
import { ViewKeys } from '@/features/robot/keys/ViewKeys';
import { moverFor, type Mover } from '@/features/robot/mover';
import { PartCallout } from '@/features/robot/PartCallout';
import { AnnotateScene3D } from '@/features/annotate/AnnotateScene3D';
import { useAnnotate } from '@/features/annotate/annotateStore';
import { partCallout } from '@/features/robot/partCalloutModel';
import { PartObject } from '@/features/robot/PartObject';
import { PartPlacement } from '@/features/robot/PartPlacement';
import { PoseLayer, PoseLayerProvider } from '@/features/robot/pose/PoseLayer';
import { PosePreview } from '@/features/robot/pose/PosePreview';
import { FOV } from '@/features/robot/projection';
import { RobotDock } from '@/features/robot/RobotDock';
import { RobotMenu, openRobotMenu } from '@/features/robot/RobotMenu';
import { RobotWires } from '@/features/robot/RobotWires';
import { DriveGround, DriveRoot } from '@/features/controls/DriveScene';
import { GrabBand } from '@/features/controls/grab/GrabBand';
import { PhysicsGrab, type GrabHandle } from '@/features/controls/grab/PhysicsGrab';
import type { BodyDrag } from '@/features/robot/useBodyDrag';
import { ViewOffset } from '@/features/robot/ViewOffset';
import { usePartsReveal } from '@/features/robot/usePartsReveal';

/** What the outline floating over the view covers on the left, in pixels: its width plus the gap to the window's edge. */
const OUTLINE = 272 + 12;

/** A view of a piece of the robot only (brief 175): one sub-assembly with what is in it, or one part by itself. */
export type RobotScope = { assembly: string } | { part: string };

const ORIGIN: Vec3 = [0, 0, 0];
const NO_IDS: ReadonlySet<string> = new Set();
const NO_CARRIERS: ReadonlyMap<string, string> = new Map();

/**
 * The robot in 3D: select parts, move what the mates and joints allow, and drill into the hierarchy.
 * `bare` leaves its own tools out (another place brings its own); `right` is what that place's panel covers;
 * `scope` shows one sub-assembly or one part alone, in a window of its own.
 * The Details panel lies over the view and never shifts it (brief 129): what is selected must not make the picture jump.
 *
 * It is built to stay fluid (brief 175): the parts that are one module with one look are drawn together, as copies
 * (PartBatch) — a draw for a shape, not for a part — so a click sorts the parts again and touches the two batches
 * the clicked part left and joined; and where the parts stand while something moves — a joint dragged, the gizmo,
 * a motion, the physics — is written to what draws them by the pose layer, without this component being drawn
 * again at all.
 */
export function Assembly3D({ bare = false, right, scope, grab = false, extra = null }: { bare?: boolean; right?: number; scope?: RobotScope; grab?: boolean; extra?: ReactNode } = {}) {
  const project = useApp((s) => s.project)!;
  const workspace = useApp((s) => s.workspace);
  const theme = useApp((s) => s.theme);
  const zoomSpeed = useZoomSpeed(0.9);
  const selection = useApp((s) => s.selection);
  const pickedAssembly = useApp((s) => s.selectedAssembly);
  const openedAssembly = useApp((s) => s.focusAssembly);
  const agentTouched = useApp((s) => s.agentTouched);
  const motionShown = useApp((s) => s.motionShown);
  // Where the physics has the robot as a whole; where it has each joint is the pose layer's. A view of one piece is for
  // editing: the drive of the whole robot (control mode, in the main window) is not shown in it.
  const simOn = useApp((s) => !scope && s.simFrame !== null);
  const groupView = useApp((s) => s.groupView);
  // Faces are picked on a part's exact solid, drawn by itself: while faces are picked, and for the part whose face stays picked.
  const pickMode = useApp((s) => s.pickMode);
  const facePick = useApp((s) => s.pickedFace);
  const pickedPart = facePick?.partId;
  // How the robot is drawn (brief 135): the projection is the camera's, the display style the materials' and the lights'.
  const { projection, display } = useApp((s) => s.robotView);
  const realistic = display === 'realistic';
  const lookup = useLookup();
  const issues = useIssues();
  const layer = useMemo(() => new PoseLayer(), []);
  const section = useSectionView(scope ? viewKey(scope) : 'robot');

  const [fitSignal, setFitSignal] = useState(0);
  // What the next fit frames when it is not everything: a part shown here from elsewhere (brief 183).
  const [aim, setAim] = useState<Bounds | null>(null);
  const fit = useCallback((to: Bounds | null = null) => { setAim(to); setFitSignal((n) => n + 1); }, []);
  // The robot itself (parts and wires), for the picture the Home page keeps of it.
  const robot = useRef<Group>(null);
  const drag = useRef<BodyDrag | null>(null);
  // Under physics the robot may be held with the mouse (brief 198): its group hands the grab its events.
  const held = useRef<GrabHandle | null>(null);
  const [flash, setFlash] = useState<ReadonlySet<string>>(NO_IDS);

  const scopeAssembly = scope && 'assembly' in scope ? scope.assembly : null;
  const scopePart = scope && 'part' in scope ? scope.part : null;
  // What this view draws at all: the whole robot, one sub-assembly, or one part — which then stands at the origin, in its own frame.
  const scoped = useMemo<PartInstance[]>(() => {
    if (scopePart) {
      const part = project.parts.find((p) => p.id === scopePart);
      return part ? [{ ...part, position: ORIGIN, rotation: ORIGIN, visible: true }] : [];
    }
    const inside = partIdsInside(project, scopeAssembly);
    return inside ? project.parts.filter((p) => inside.has(p.id)) : project.parts;
  }, [project.parts, project.assemblies, scopeAssembly, scopePart]);
  const scopedIds = useMemo(() => (scope ? new Set(scoped.map((p) => p.id)) : null), [scope, scoped]);
  const partById = useMemo(() => new Map(project.parts.map((p) => [p.id, p])), [project.parts]);
  // A circuit board and what it carries are one component here (brief 189): selected, shown and hidden as one. A part by
  // itself is only itself; in a view of one sub-assembly, only a board that view draws carries anything.
  const carriers = useMemo<ReadonlyMap<string, string>>(() => {
    if (scopePart) return NO_CARRIERS;
    const all = boardCarriers(project);
    return scopedIds ? new Map([...all].filter(([, board]) => scopedIds.has(board))) : all;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.parts, project.mates, project.customModules, project.pcb, project.boards, scopePart, scopedIds]);

  // The sub-assembly the view is opened on. In a view of one sub-assembly that is its own business: anything outside it means the sub-assembly itself.
  const focus = useMemo(() => {
    if (scopePart) return null;
    if (!scopeAssembly) return openedAssembly;
    return openedAssembly && subtreeIds(project, scopeAssembly).includes(openedAssembly) ? openedAssembly : scopeAssembly;
  }, [project.assemblies, scopeAssembly, scopePart, openedAssembly]);
  const inFocus = useMemo(() => partIdsInside(project, focus), [project.parts, project.assemblies, focus]);

  // Reframe a changed focus before a reveal asks to fit its own bounds in that focus.
  const lastFocus = useRef(focus);
  useEffect(() => {
    if (lastFocus.current === focus) return;
    lastFocus.current = focus;
    fit();
  }, [focus]);

  const partsAction = useApp((s) => s.robotFromParts);
  const partsNavigation = !bare && !scope && workspace === 'assembly';
  const revealed = usePartsReveal(partsNavigation, partById, inFocus, lookup, fit);
  const placement = partsNavigation && partsAction?.kind === 'place' ? partsAction : null;
  const [readyPlacement, setReadyPlacement] = useState<typeof placement>(null);
  const placementDef = placement ? lookup(placement.moduleId) : null;
  useEffect(() => {
    if (!placement) return;
    const state = useApp.getState();
    if (!placementDef) {
      useApp.setState({ robotFromParts: null });
      state.toast('error', 'This design is no longer in the project.');
      return;
    }
    state.select([]);
    state.selectAssembly(null);
    state.setDetails(false);
  }, [placement, placementDef]);

  // What is selected in this view: another window may have picked something this one does not show.
  const selected = useMemo(() => new Set(scopedIds ? selection.filter((id) => scopedIds.has(id)) : selection), [selection, scopedIds]);
  const primary = scopePart || revealed.size > 1 ? undefined : [...selected].pop();
  const selectedAssembly = pickedAssembly && (!scopeAssembly || subtreeIds(project, scopeAssembly).includes(pickedAssembly)) && !scopePart ? pickedAssembly : null;

  // What the selection may move: a joint, a group of parts fixed together, or nothing.
  const mover = useMemo<Mover>(
    // A moment of a motion is a picture of the robot, not its pose: there is nothing to grab.
    () =>
      simOn
        ? { kind: 'none', hint: 'Physics is on: the robot is where the simulation puts it' }
        : motionShown
          ? { kind: 'none', hint: 'Showing a moment of the motion · “Edit this moment” puts the robot in this pose so it can be changed' }
          : placement ? { kind: 'none' } : moverFor(project, lookup, selectedAssembly, primary),
    [project.parts, project.assemblies, project.mates, lookup, selectedAssembly, primary, motionShown, simOn, placement],
  );
  const inAssembly = useMemo(() => new Set(selectedAssembly ? partsIn(project, selectedAssembly).map((p) => p.id) : []), [project.parts, project.assemblies, selectedAssembly]);
  // Where parts collide, and which parts: drawn in red so a clash is seen the moment it is made.
  const clashes = useMemo(() => (scopePart ? [] : issues.filter((i) => i.at && i.parts?.length)), [issues, scopePart]);
  const clashing = useMemo(() => new Set(clashes.flatMap((i) => i.parts!)), [clashes]);

  // An electrical part selected is called out (brief 183), as on the PCB's 3D board: not while its details are open, nor in a
  // place that shows the robot for something else (Motion, control mode). Its × or Details put it away for that part.
  const details = useApp((s) => s.details);
  const [calloutClosed, setCalloutClosed] = useState<string | null>(null);
  useEffect(() => { if (calloutClosed && calloutClosed !== primary) setCalloutClosed(null); }, [primary]);
  useEffect(() => { if (details && primary) setCalloutClosed(primary); }, [details, primary]);
  // A note on the part, open from the queue, has a leader of its own there (brief 209): the callout steps aside meanwhile.
  const noteOn = useAnnotate((s) => (s.composer?.at === 'tray' && s.composer.target.kind === 'part' ? s.composer.target.ids?.[0] ?? null : null));
  const calloutOn = !placement && !bare && !scopePart && workspace === 'assembly' && !details && !motionShown && !simOn && selected.size === 1 && !!primary && calloutClosed !== primary && noteOn !== primary && (!inFocus || inFocus.has(primary));
  const callout = useMemo(() => (calloutOn ? partCallout(project, lookup, primary!) : null), [calloutOn, project, lookup, primary]);
  // Its own bounds, which the line stands on top of where the part is drawn now. A circuit board's line stands off its middle,
  // toward a corner: the move gizmo's arms stand on the middle, its upward one blue like the line (brief 189).
  const calloutBox = useMemo(() => {
    const def = callout && lookup(project.parts.find((p) => p.id === callout.id)?.moduleId ?? '');
    if (!def) return null;
    const box = geometryBounds(def.geometry);
    if (!def.board) return box;
    const x = box.min[0] + (box.max[0] - box.min[0]) * 0.8, y = box.min[1] + (box.max[1] - box.min[1]) * 0.8;
    return { min: [x, y, box.min[2]], max: [x, y, box.max[2]] } as typeof box;
  }, [callout?.id, project.parts, lookup]);

  // What the camera frames: the sub-assembly being looked at, or everything this view draws.
  const bounds = useMemo(
    () => unionBounds(scoped.filter((p) => !inFocus || inFocus.has(p.id)).flatMap((p) => (lookup(p.moduleId) ? [partWorldBounds(lookup(p.moduleId)!, p)] : []))),
    [scoped, inFocus, lookup],
  );
  const sectionOn = !bare && !!bounds && section.settings.enabled && !placement;
  const sectionHandle = sectionOn && section.settings.showPlane;
  const facePart = sectionOn && scoped.find((part) => part.id === pickedPart && (!inFocus || inFocus.has(part.id)));
  const faceDef = facePart && lookup(facePart.moduleId);
  const sectionFace = faceDef && facePick && knownFace(faceDef, facePick);
  function usePickedFace() {
    const matrix = new Matrix4();
    if (!facePart || !sectionFace || !layer.standsOf(facePart.id, matrix) || !robot.current) return;
    robot.current.updateWorldMatrix(true, false);
    matrix.premultiply(robot.current.matrixWorld);
    section.useReference({ origin: v3(sectionFace.center).applyMatrix4(matrix).toArray(), normal: v3(sectionFace.axis).transformDirection(matrix).toArray() });
  }

  useEffect(() => {
    // Only for what is left of the flash: a view opened later must not flash an old change again.
    const left = 1500 - (Date.now() - agentTouched.at);
    if (!agentTouched.ids.length || left <= 0) return;
    setFlash(new Set(agentTouched.ids));
    const t = window.setTimeout(() => setFlash(NO_IDS), left);
    return () => window.clearTimeout(t);
  }, [agentTouched]);

  useEffect(() => {
    const onFit = () => fit();
    window.addEventListener('rs:fit', onFit);
    return () => window.removeEventListener('rs:fit', onFit);
  }, []);

  // A part shown here from elsewhere — "See it in the robot" (brief 183): selected already, framed with what is round it.
  const reveal = useApp((s) => s.robotReveal);
  useEffect(() => {
    if (!reveal || bare || scope || workspace !== 'assembly') return;
    const part = scoped.find((p) => p.id === reveal), def = part && lookup(part.moduleId);
    if (!part || !def) return;
    useApp.setState({ robotReveal: null });
    setCalloutClosed(null);
    const b = partWorldBounds(def, part), room = 60;
    fit({ min: [b.min[0] - room, b.min[1] - room, b.min[2] - room], max: [b.max[0] + room, b.max[1] + room, b.max[2] + room] });
  }, [reveal, scoped, lookup, workspace]);

  // A part by itself is all there is to see: when its size changes (a dimension was typed over) it is framed again.
  const size = scopePart && bounds ? bounds.max.map((n, k) => Math.round(n - bounds.min[k])).join('x') : '';
  const lastSize = useRef(size);
  useEffect(() => {
    if (lastSize.current === size) return;
    const first = !lastSize.current;
    lastSize.current = size;
    if (!first) fit();
  }, [size]);

  // A selected part is always drawn as selected, also in a see-through group: what was picked in the tree can be found.
  // The same function until one of the things it reads changes: the parts and the wires are then drawn from it again.
  const lookOf = useCallback(
    (part: PartInstance): PartLook => {
      if (inFocus && !inFocus.has(part.id)) return 'ghost';
      const board = carriers.get(part.id);
      if (revealed.has(part.id) || (board && revealed.has(board))) return 'revealed';
      if (selected.has(part.id) || inAssembly.has(part.id) || (board && selected.has(board))) return scopePart ? 'normal' : 'selected';
      // What sits on a board is seen through with its board.
      const shownAs = (board && partById.get(board)) || part, def = lookup(shownAs.moduleId);
      if (def && groupView[groupOf(shownAs, def)] === 'faded') return 'faded';
      return flash.has(part.id) ? 'agent' : clashing.has(part.id) ? 'problem' : 'normal';
    },
    [inFocus, selected, revealed, inAssembly, scopePart, lookup, groupView, flash, clashing, carriers, partById],
  );

  // Every solid part that is shown, sorted into batches of parts drawn alike and the few drawn by themselves: the
  // part that shows its mounting points, and those whose faces are picked. The sorting is done again when a look
  // changes; a batch whose parts are the same as before is not touched (PartBatch and PartObject are memoized).
  const plan = useMemo(() => {
    const shown = scoped.flatMap((part): Shown[] => {
      const def = lookup(part.moduleId);
      if (!def || part.route) return [];
      const look = lookOf(part);
      if (look === 'revealed') return [{ part: part.visible === false ? { ...part, visible: true } : part, def, look }];
      // A hidden group is not drawn at all (brief 48); the wires are drawn all at once, as one mesh (RobotWires).
      if (groupView[groupOf(part, def)] === 'hidden') return [];
      // What sits on a board is hidden with its board (brief 189).
      const board = carriers.get(part.id), holder = board ? partById.get(board) : undefined, holderDef = holder && lookup(holder.moduleId);
      if (holder && (holder.visible === false || (holderDef && groupView[groupOf(holder, holderDef)] === 'hidden'))) return [];
      return [{ part, def, look }];
    });
    return batched(shown, ({ part, look }) => part.id === primary || part.id === scopePart || part.id === pickedPart || (pickMode && look !== 'ghost' && look !== 'faded'));
  }, [scoped, lookup, groupView, lookOf, primary, scopePart, pickedPart, pickMode, carriers, partById]);
  const solids = useMemo(
    () => (
      <>
        {plan.alone.map(({ part, def, look }) => (
          // A board's mounting points are many and lie under what it carries: it is one component, and they are not drawn (brief 189).
          <PartObject key={part.id} part={part} def={def} look={look} style={drawn(display, look, theme)} showPorts={(part.id === primary && !def.board) || part.id === scopePart} />
        ))}
        {plan.batches.map((batch) => (
          <PartBatch key={batch.key} def={batch.def} look={batch.look} style={drawn(display, batch.look, theme)} hidden={batch.hidden} parts={batch.parts} />
        ))}
      </>
    ),
    [plan, display, theme, primary, scopePart],
  );
  const wires = useMemo(
    () =>
      scoped.filter(isRouted).filter((wire) => {
        const def = lookup(wire.moduleId);
        return !!def && (revealed.has(wire.id) || (wire.visible !== false && groupView[groupOf(wire, def)] !== 'hidden'));
      }),
    [scoped, lookup, groupView, revealed],
  );
  // The parts a joint carries: they are dragged by their bodies.
  const carried = useMemo(() => (mover.kind === 'joint' ? new Set(movingParts(project, mover.mate)) : NO_IDS), [project.parts, project.mates, mover]);
  // While a joint can be moved, the parts it carries are dragged by their bodies: their events come by the robot's group.
  const bodyDrag = useMemo(
    () => ({
      onPointerDown: (e: ThreeEvent<PointerEvent>) => drag.current?.onPointerDown(e),
      onPointerOver: (e: ThreeEvent<PointerEvent>) => drag.current?.onPointerOver(e),
      onPointerOut: (e: ThreeEvent<PointerEvent>) => drag.current?.onPointerOut(e),
    }),
    [],
  );
  const grabbing = simOn && grab;
  const grabEvents = useMemo(
    () => ({
      onPointerDown: (e: ThreeEvent<PointerEvent>) => held.current?.onPointerDown(e),
      onPointerOver: (e: ThreeEvent<PointerEvent>) => held.current?.onPointerOver(e),
      onPointerOut: (e: ThreeEvent<PointerEvent>) => held.current?.onPointerOut(e),
    }),
    [],
  );
  const scene = realistic ? STUDIO[theme] : SCENE[theme];
  // How high a callout's line rises: a share of what is looked at, so it clears the parts round it.
  const rise = bounds ? Math.min(90, Math.max(25, Math.hypot(...bounds.max.map((n, k) => n - bounds.min[k])) * .12)) : 40;
  const outline = !scopePart && workspace === 'assembly' ? OUTLINE : 0;

  return (
    <div className="view">
      <Canvas
        frameloop="demand"
        style={placementDef ? { cursor: 'crosshair' } : undefined}
        dpr={[1, 2]}
        gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
        shadows={realistic ? 'percentage' : false}
        camera={{ position: savedView.position.toArray(), up: [0, 0, 1], fov: FOV, near: 1, far: 100000 }}
        onPointerMissed={(e) => {
          // A right-click on nothing asks for the view's own menu and leaves the selection as it is.
          if (e.type === 'contextmenu') return bare ? undefined : openRobotMenu(e.clientX, e.clientY, { view: true });
          useApp.getState().select([]);
          useApp.getState().selectAssembly(null);
        }}
      >
        <color attach="background" args={[scene.background]} />
        {/* A simulated robot is kept in the middle: the ground slides away under it instead. A part by itself stands on no ground. */}
        <DriveGround physics={!scope} realistic={realistic && !sectionOn} grid={!scopePart && !sectionOn} theme={theme} bounds={bounds} />
        {/* The origin: the robot's, or — for a part by itself — the part's own frame, drawn to the part's scale. */}
        {!simOn && !realistic && <OriginTriad length={scopePart && bounds ? Math.max(6, Math.min(40, Math.max(...bounds.max.map((n, k) => n - bounds.min[k])) * 0.45)) : 40} />}
        <SnapshotSource robot={robot} />
        <PoseLayerProvider value={layer}>
          <PosePreview layer={layer} project={project} lookup={lookup} physics={!scope} />
          <group ref={robot} {...(mover.kind === 'joint' && !sectionHandle ? bodyDrag : grabbing ? grabEvents : {})}>
            {solids}
            {wires.length > 0 && <RobotWires project={project} lookup={lookup} wires={wires} lookOf={lookOf} display={display} theme={theme} physics={!scope} />}
          </group>
          <DriveRoot robot={robot} enabled={!scope} />
          {grabbing && <PhysicsGrab handle={held} robot={robot} />}
          {simOn && <GrabBand robot={robot} />}
          {!sectionHandle && mover.kind === 'group' && <GroupMover mover={mover} />}
          {!sectionHandle && mover.kind === 'joint' && <JointMover mover={mover} carried={carried} drag={drag} />}
          {callout && calloutBox && <PartCallout callout={callout} local={calloutBox} rise={rise} onDetails={() => { setCalloutClosed(callout.id); useApp.getState().setDetails(true); }} onClose={() => setCalloutClosed(callout.id)} />}
          {/* AI Annotate (brief 209): what a click would pick lit purple, and the leader of a note being edited. */}
          <AnnotateScene3D robot={robot} />
        </PoseLayerProvider>
        {/* What the place that shows the robot draws in its scene besides (Motion: the trace of a motion, brief 199). */}
        {extra}
        {clashes.map((issue, i) => (
          <mesh key={i} position={issue.at} renderOrder={20}>
            <sphereGeometry args={[2.4, 16, 12]} />
            <meshBasicMaterial color="#ff4d57" depthTest={false} transparent opacity={0.9} />
          </mesh>
        ))}
        <OrbitControls makeDefault enableDamping dampingFactor={0.14} zoomSpeed={zoomSpeed} mouseButtons={VIEW_MOUSE} />
        {placement && placementDef && <PartPlacement action={placement} def={placementDef} onReady={setReadyPlacement} />}
        <CameraRig bounds={aim ?? bounds} fitSignal={fitSignal} projection={projection} />
        {sectionOn && bounds && <SectionScene target={robot} section={section} bounds={bounds} />}
        <ViewKeys />
        <CameraPoseSync />
        <ViewRender realistic={realistic && !sectionOn} />
        <ViewOffset left={outline} right={right ?? 0} />
        <GizmoHelper alignment="bottom-left" renderPriority={2} margin={[outline ? OUTLINE + 56 : 68, 68]}>
          <GizmoViewport axisColors={['#ff6b6b', '#51cf66', '#4c8dff']} labelColor="#0b0d11" />
        </GizmoHelper>
      </Canvas>

      <ViewSelector />
      {!bare && <Breadcrumb scope={scope} />}

      {!scope && !placementDef && project.parts.length === 0 && (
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
      {!bare && <RobotDock mover={sectionHandle ? { kind: 'none' } : mover} onFit={() => fit()} scope={scope} section={section} canSection={!!bounds} placing={placementDef ? { name: placementDef.name, ready: readyPlacement === placement } : undefined} />}
      {sectionOn && bounds && <SectionTools section={section} bounds={bounds} onUseFace={sectionFace && sectionFace.kind === 'plane' ? usePickedFace : undefined} />}
      {!bare && !scopePart && <DetailsPanel />}
      {!bare && <RobotMenu />}
      {!bare && <KeysSheet />}
    </div>
  );
}
