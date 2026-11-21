import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { jointUnit, joints, restValue, type JointMate } from '@core/joints';
import { dispatch, useApp } from '@/state/store';
import { NumberField } from '@/ui/NumberField';
import { JointEditor } from './JointEditor';

/** One joint as a slider: drag to see the robot move (a local preview), let go to make it the pose. `bare` leaves the name out. */
export function JointSlider({ mate, bare = false }: { mate: JointMate; bare?: boolean }) {
  const { joint } = mate;
  const setPreview = useApp((s) => s.setJointPreview);
  // While a moment of a motion is shown the sliders would fight it: they wait.
  const motionShown = useApp((s) => s.motionShown);
  const [live, setLive] = useState(joint.value);
  useEffect(() => setLive(joint.value), [joint.value]);
  const commit = () => {
    setPreview(null);
    if (live !== joint.value) void dispatch({ type: 'joint.move', values: { [mate.id]: live } });
  };
  if (joint.type === 'continuous') {
    return (
      <label className={`joint-row ${bare ? 'bare' : ''}`}>
        {!bare && <span className="k">{joint.name}</span>}
        <NumberField value={joint.value} disabled={motionShown} title={`${joint.name}, angle in degrees`} onCommit={(value) => void dispatch({ type: 'joint.move', values: { [mate.id]: value } })} />
        <span className="v">°</span>
      </label>
    );
  }
  return (
    <label className={`joint-row ${bare ? 'bare' : ''}`} title={`${joint.name}: ${joint.min} … ${joint.max}${jointUnit(joint)}`}>
      {!bare && <span className="k">{joint.name}</span>}
      <input
        type="range"
        min={joint.min}
        max={joint.max}
        step={1}
        value={live}
        disabled={motionShown}
        onChange={(e) => {
          const v = Number(e.target.value);
          setLive(v);
          setPreview({ [mate.id]: v });
        }}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <span className="v">
        {live}
        {jointUnit(joint)}
      </span>
    </label>
  );
}

/** Every joint of the robot as a slider, with a way back to the pose it was built in. */
export function JointsPanel() {
  const project = useApp((s) => s.project)!;
  const [editing, setEditing] = useState(false);
  const all = joints(project);
  const canAdd = project.mates.some((mate) => !mate.joint);
  const moved = all.filter((m) => m.joint.value !== 0 && restValue(m.joint) === 0);
  return (
    <div className="section">
      <div className="section-title">
        Joints
        <span className="right joint-panel-actions">
          {moved.length > 0 ? (
            <a className="link" onClick={() => void dispatch({ type: 'joint.move', values: Object.fromEntries(moved.map((m) => [m.id, 0])) })}>
              Back to 0
            </a>
          ) : (
            all.length
          )}
          {canAdd && <button className="btn" type="button" onClick={() => setEditing(true)}><Plus size={13} /> Add joint</button>}
        </span>
      </div>
      {all.map((m) => (
        <JointSlider key={m.id} mate={m} />
      ))}
      {editing && <JointEditor key={project.id} close={() => setEditing(false)} />}
    </div>
  );
}
