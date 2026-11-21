import { ChevronRight, Cog, Link2, Move3d } from 'lucide-react';
import { carriedBy, freedomOf, holderOf } from '@core/constraints';
import { jointUnit, type JointMate } from '@core/joints';
import type { PartInstance } from '@core/types';
import { JointSlider } from '@/features/inspector/JointsPanel';
import { useApp } from '@/state/store';
import { Block, Meter } from './blocks';
import { travelShare } from './detailsModel';

const C = 48;
const R = 36;
/** A point of the dial: 0° is up, a positive angle goes clockwise. */
const at = (deg: number, r = R): string => `${(C + r * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(C - r * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`;
const arc = (from: number, to: number): string => `M ${at(from)} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;

/** A turning joint as a dial: the arc it may turn through, where zero is, and where it stands now. */
function Dial({ min, max, value }: { min: number; max: number; value: number }) {
  // A joint that turns all the way round has no ends to draw.
  const whole = max - min >= 360;
  const lo = whole ? -180 : min;
  const hi = whole ? 179.9 : max;
  const zero = Math.min(hi, Math.max(lo, 0));
  const v = Math.min(hi, Math.max(lo, value));
  return (
    <svg className="dt-dial" viewBox="0 0 96 96" aria-hidden>
      <circle className="ring" cx={C} cy={C} r={R} />
      <path className="travel" d={arc(lo, hi)} />
      {v !== zero && <path className="turned" d={v > zero ? arc(zero, v) : arc(v, zero)} />}
      {min <= 0 && max >= 0 && <path className="zero" d={`M ${at(0, R - 6)} L ${at(0, R + 6)}`} />}
      <path className="needle" d={`M ${C} ${C} L ${at(v, R - 3)}`} />
      <circle className="hub" cx={C} cy={C} r={4} />
    </svg>
  );
}

function JointBlock({ mate, fixedTo }: { mate: JointMate; fixedTo?: string }) {
  const { joint } = mate;
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  // The slider previews a value before it is stored: the dial follows it.
  const value = useApp((s) => s.jointPreview?.[mate.id]) ?? joint.value;
  const unit = jointUnit(joint);
  const driver = joint.actuator ? project.parts.find((p) => p.id === joint.actuator) : undefined;
  return (
    <Block title={joint.type === 'prismatic' ? 'Slides on a joint' : 'Turns on a joint'} right={joint.name}>
      <div className="dt-joint">
        {joint.type === 'revolute' ? <Dial min={joint.min} max={joint.max} value={value} /> : null}
        <div className="grow">
          <div className="dt-big">
            {value}
            {unit}
          </div>
          <div className="dt-note">
            {joint.type === 'continuous' ? 'Continuous rotation' : `travel ${joint.min}${unit} … ${joint.max}${unit}`}
          </div>
          {joint.type === 'prismatic' && <Meter value={travelShare(joint.min, joint.max, value)} tone="accent" />}
          {driver && (
            <button className="dt-link" title="Select what drives this joint" onClick={() => select([driver.id])}>
              <Cog size={12} /> {driver.name}
              <span className="mono">{driver.id}</span>
            </button>
          )}
        </div>
      </div>
      <JointSlider mate={mate} bare />
      {fixedTo && <p className="dt-note">Fixed to {fixedTo}, which moves with this joint.</p>}
    </Block>
  );
}

/**
 * How a part can move — the first thing to know about a part of a mechanism: on a joint
 * (its dial, and its slider), fixed to something, or free.
 */
export function Moves({ part }: { part: PartInstance }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const partOf = (id: string) => project.parts.find((p) => p.id === id);
  const hold = holderOf(project, part.id);
  const freedom = freedomOf(project, part.id);

  if (freedom.kind === 'joint') return <JointBlock mate={freedom.mate} fixedTo={hold && !hold.joint ? (partOf(hold.a.partId)?.name ?? hold.a.partId) : undefined} />;

  if (hold) {
    const on = partOf(hold.a.partId);
    const root = partOf(freedom.root);
    return (
      <Block title="Mounted on">
        <button className="dt-go" title="Select what it is mounted on" onClick={() => select([hold.a.partId])}>
          <span className="ico">
            <Link2 size={15} />
          </span>
          <span className="grow">
            <b>{on?.name ?? hold.a.partId}</b>
            <i className="mono">
              {hold.b.portId} → {hold.a.partId}.{hold.a.portId}
            </i>
          </span>
          <ChevronRight size={14} />
        </button>
        <p className="dt-note">It is held there. Moving {root?.name ?? freedom.root} moves everything fixed together.</p>
      </Block>
    );
  }

  const carried = carriedBy(project, freedom.root).length - 1;
  return (
    <Block title="Free to move">
      <div className="dt-free">
        <Move3d size={15} />
        <p className="dt-note">
          {carried > 0
            ? `Nothing holds it. ${carried} part${carried > 1 ? 's are' : ' is'} fixed to it and move${carried > 1 ? '' : 's'} along.`
            : 'Nothing holds it: drag its gizmo in the 3D view, or mount it on another part under Placement.'}
        </p>
      </div>
    </Block>
  );
}
