import { Gamepad2, Magnet, MousePointerClick, Move3d, PanelRight, Rotate3d, Scan, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dispatch, useApp, useLookup } from '@/state/store';
import { JointsPanel } from '@/features/inspector/JointsPanel';
import { PickedFace } from '@/features/inspector/sections/PickedFace';
import type { RobotScope } from '@/features/robot/Assembly3D';
import type { Mover } from '@/features/robot/mover';
import { useSetting } from '@/state/settings';
import { cancelPartPlacement } from '@/features/robot/fromParts';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { SectionButton } from '@/three/section/SectionTools';
import type { SectionControls } from '@/three/section/useSectionView';

/**
 * The few tools of the 3D view, in one row under the robot. Only what the moment needs:
 * the gizmo's Move / Rotate appear when the selection is moved by the gizmo, Details and
 * Delete when something is selected (brief 129: a click opens no card — Details is asked for
 * here), and every joint's slider opens from "Pose". A face picked with "Pick faces" says
 * what it is right above the dock. Behind a line of its
 * own, because it is another thing than building: Controls, which leads into control mode.
 * No line of text: it took room, and the dock jumped as it changed (brief 81).
 * A view of a piece of the robot (`scope`, brief 175) has no control mode, and a part by itself only Pick faces and Fit.
 */
export function RobotDock({ mover, onFit, scope, placing, section, canSection }: {
  mover: Mover; onFit(): void; scope?: RobotScope; placing?: { name: string; ready: boolean };
  section: SectionControls; canSection: boolean;
}) {
  const hasMates = useApp((s) => s.project!.mates.length > 0);
  const motion = useApp((s) => s.workspace === 'motion');
  const selection = useApp((s) => s.selection);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const details = useApp((s) => s.details);
  const setDetails = useApp((s) => s.setDetails);
  const lookup = useLookup();
  // The part a face was picked on, while faces are picked.
  const faceOf = useApp((s) => (s.pickMode && s.pickedFace ? s.project!.parts.find((p) => p.id === s.pickedFace!.partId) : undefined));
  const faceDef = faceOf && lookup(faceOf.moduleId);
  const alone = !!scope && 'part' in scope;
  const picked = !alone && (selection.length > 0 || !!selectedAssembly);
  const mode = useApp((s) => s.transformMode);
  const snap = useApp((s) => s.snap);
  const snapMove = useSetting('robot.snapMove');
  const snapTurn = useSetting('robot.snapTurn');
  const pickMode = useApp((s) => s.pickMode);
  const setMode = useApp((s) => s.setTransformMode);
  const toggleSnap = useApp((s) => s.toggleSnap);
  const togglePickMode = useApp((s) => s.togglePickMode);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const [pose, setPose] = useState(false);

  useEffect(() => {
    if (!pose) return;
    const close = () => setPose(false);
    window.addEventListener('rs:escape', close);
    return () => window.removeEventListener('rs:escape', close);
  }, [pose]);

  if (placing) return <WorkspaceDock label="Part placement"><span className="hint" role="status">{placing.ready ? `Click to place ${placing.name}` : 'Preparing placement…'}</span><button className="tool" onClick={cancelPartPlacement} title="Cancel placement (Esc)"><X size={15} /> Cancel</button></WorkspaceDock>;

  return (
    <>
      {faceOf && faceDef ? (
        <div className="pop float face-pop">
          <PickedFace part={faceOf} def={faceDef} />
        </div>
      ) : (
        pose && (
          <div className="pop float pose-pop">
            <JointsPanel />
          </div>
        )
      )}
      <WorkspaceDock label={motion ? 'Motion tools' : 'Robot tools'}>
        {hasMates && !alone && (
          <button className={`tool ${pose ? 'on' : ''}`} title="Move the robot's joints or make a mate movable" onClick={() => setPose(!pose)}>
            <SlidersHorizontal size={15} /> Pose
          </button>
        )}
        <button className={`tool ${pickMode ? 'on' : ''}`} title="Pick faces (P): point at a part to inspect its faces. Custom parts can also gain mounting points." onClick={togglePickMode}>
          <MousePointerClick size={15} /> Pick faces
        </button>
        <button className="tool" title="Fit the view (F)" onClick={onFit}>
          <Scan size={15} /> Fit
        </button>
        <SectionButton section={section} className={`tool ${section.settings.enabled ? 'on' : ''}`} disabled={!canSection} />
        {(mover.kind === 'group' || picked) && <span className="sep" />}
        {mover.kind === 'group' && (
          <>
            <div className="seg">
              <button className={mode === 'translate' ? 'on' : ''} title="Move with the gizmo (W)" onClick={() => setMode('translate')}>
                <Move3d size={14} /> Move
              </button>
              <button className={mode === 'rotate' ? 'on' : ''} title="Rotate with the gizmo (E)" onClick={() => setMode('rotate')}>
                <Rotate3d size={14} /> Rotate
              </button>
            </div>
            <button className={`tool ${snap ? 'on' : ''}`} title={`Snap: ${snapMove} mm / ${snapTurn}° — the steps are in Settings`} onClick={toggleSnap}>
              <Magnet size={15} /> Snap
            </button>
          </>
        )}
        {picked && (
          <button className={`tool ${details ? 'on' : ''}`} title="Details of what is selected (D) — also by a double-click, or from its right-click menu" onClick={() => setDetails(!details)}>
            <PanelRight size={15} /> Details
          </button>
        )}
        {selection.length > 0 && !alone && !motion && (
          <button className="tool" title="Delete the selected parts (Del)" onClick={() => void dispatch({ type: 'part.remove', ids: selection })}>
            <Trash2 size={15} /> Delete
          </button>
        )}
        {!scope && !motion && (
          <>
            <span className="sep" />
            <button className="tool" title="Control mode: the keyboard and a gamepad drive the robot" onClick={() => setWorkspace('controls')}>
              <Gamepad2 size={15} /> Controls
            </button>
          </>
        )}
      </WorkspaceDock>
    </>
  );
}
