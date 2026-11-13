import { Lock, LockOpen } from 'lucide-react';
import { holderOf } from '@core/constraints';
import type { PartInstance, Vec3 } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { NumberField } from '@/ui/NumberField';

/** Where a part is, as numbers. Typed in only for a part nothing holds. */

export function Transform({ part }: { part: PartInstance }) {
  // A part mounted on another is held there: its place follows from the mate, so it is shown but not typed in.
  const hold = useApp((s) => holderOf(s.project!, part.id));
  const set = (key: 'position' | 'rotation', i: number, v: number) => {
    const next = [...part[key]] as Vec3;
    next[i] = v;
    void dispatch({ type: 'part.update', id: part.id, patch: { [key]: next } });
  };
  return (
    <div className="section">
      <div className="section-title">
        Transform
        <button
          className="icon-btn sm right"
          title={part.locked ? 'Unlock' : 'Lock (hide the gizmo)'}
          onClick={() => void dispatch({ type: 'part.update', id: part.id, patch: { locked: !part.locked } })}
        >
          {part.locked ? <Lock size={13} /> : <LockOpen size={13} />}
        </button>
      </div>
      {(['position', 'rotation'] as const).map((key) => (
        <div className="field" key={key}>
          <label>{key === 'position' ? 'Position mm' : 'Rotation °'}</label>
          <div className="xyz">
            {['X', 'Y', 'Z'].map((axis, i) => (
              <div className="axis" key={axis}>
                <span>{axis}</span>
                <NumberField value={part[key][i]} step={key === 'position' ? 1 : 15} disabled={part.locked || !!hold} onCommit={(v) => set(key, i, v)} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {hold && (
        <p className="desc" style={{ margin: '6px 0 0' }}>
          {hold.joint ? `Moves with joint ${hold.joint.name}: drag its ring in the 3D view.` : `Fixed to ${hold.a.partId}: it moves with what it is mounted on.`}
        </p>
      )}
    </div>
  );
}
