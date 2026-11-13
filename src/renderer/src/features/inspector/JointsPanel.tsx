import { useEffect, useState } from 'react';
import { jointUnit, joints, type JointMate } from '@core/joints';
import { dispatch, useApp } from '@/state/store';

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
  const all = joints(project);
  if (!all.length) return null;
  const moved = all.filter((m) => m.joint.value !== 0 && m.joint.min <= 0 && m.joint.max >= 0);
  return (
    <div className="section">
      <div className="section-title">
        Joints
        <span className="right">
          {moved.length > 0 ? (
            <a className="link" onClick={() => void dispatch({ type: 'joint.move', values: Object.fromEntries(moved.map((m) => [m.id, 0])) })}>
              Back to 0
            </a>
          ) : (
            all.length
          )}
        </span>
      </div>
      {all.map((m) => (
        <JointSlider key={m.id} mate={m} />
      ))}
    </div>
  );
}
