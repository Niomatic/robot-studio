import { carriedBy, freedomOf, holderOf } from '@core/constraints';
import { jointUnit } from '@core/joints';
import type { PartInstance } from '@core/types';
import { useApp } from '@/state/store';
import { JointSlider } from '../JointsPanel';

/**
 * How a part can move, in words: with a joint (and here is its slider), fixed to
 * something, or free. This is the first thing to know about a part of a mechanism.
 */
export function Motion({ part }: { part: PartInstance }) {
  const project = useApp((s) => s.project)!;
  const nameOf = (id: string) => project.parts.find((p) => p.id === id)?.name ?? id;
  const hold = holderOf(project, part.id);
  const freedom = freedomOf(project, part.id);

  if (freedom.kind === 'joint') {
    const { joint } = freedom.mate;
    const unit = jointUnit(joint);
    return (
      <div className="section">
        <div className="section-title">
          Moves with <span className="right">{joint.name}</span>
        </div>
        <JointSlider mate={freedom.mate} bare />
        <div className="kv" style={{ marginTop: 8 }}>
          <span className="k">travel</span>
          <span className="v">
            {joint.min}
            {unit} … {joint.max}
            {unit}
          </span>
          {joint.actuator && (
            <>
              <span className="k">driven by</span>
              <span className="v">{nameOf(joint.actuator)}</span>
            </>
          )}
        </div>
        {hold && !hold.joint && (
          <p className="desc" style={{ margin: '8px 0 0' }}>
            Fixed to {nameOf(hold.a.partId)}, which turns with this joint.
          </p>
        )}
      </div>
    );
  }

  const carried = carriedBy(project, freedom.root).length - 1;
  return (
    <div className="section">
      <div className="section-title">{hold ? 'Mounted on' : 'Free to move'}</div>
      <p className="desc" style={{ margin: 0 }}>
        {hold
          ? `${nameOf(hold.a.partId)}. It cannot be moved on its own — moving ${nameOf(freedom.root)} moves everything fixed together.`
          : carried > 0
            ? `Nothing holds it. ${carried} part${carried > 1 ? 's are' : ' is'} fixed to it and move${carried > 1 ? '' : 's'} along.`
            : 'Nothing holds it: drag the gizmo, or mount it on another part under Details.'}
      </p>
    </div>
  );
}
