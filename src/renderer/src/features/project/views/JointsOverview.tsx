import { MoveVertical, Orbit, RotateCw } from 'lucide-react';
import { useMemo } from 'react';
import { assemblyPath } from '@core/assembly';
import { joints, jointUnit, type JointMate } from '@core/joints';
import type { Joint } from '@core/types';
import { useApp } from '@/state/store';
import { Block, Page, Stats, plural, type OverviewProps } from './blocks';
import { SimulationSensors } from './SimulationSensors';

/** Where a joint can go, on a scale every revolute joint shares (a half turn each way), so their travels compare at a glance. */
function Travel({ joint }: { joint: Joint }) {
  if (joint.type === 'continuous') return <span className="pv-travel" aria-label="Continuous rotation" />;
  const [lo, hi] = joint.type === 'revolute' ? [-180, 180] : [Math.min(0, joint.min), Math.max(0, joint.max, joint.min + 1)];
  const at = (v: number) => `${((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100}%`;
  return (
    <span className="pv-travel" title={`From ${joint.min}${jointUnit(joint)} to ${joint.max}${jointUnit(joint)}; it stands at ${joint.value}${jointUnit(joint)}`}>
      <span className="pv-travel-span" style={{ left: at(joint.min), right: `calc(100% - ${at(joint.max)})` }} />
      {lo < 0 && hi > 0 && <span className="pv-travel-zero" style={{ left: at(0) }} />}
      <span className="pv-travel-now" style={{ left: at(joint.value) }} />
    </span>
  );
}

/** The mates file: how the parts hold together — the joints the robot moves by, each with its travel and what drives it, in the sub-assembly it belongs to. */
export function JointsOverview(_: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  const all = joints(project);
  const name = (id: string) => project.parts.find((p) => p.id === id)?.name ?? id;

  // By the top-level sub-assembly of the part a joint moves: one leg, one arm.
  const byAssembly = useMemo(() => {
    const out = new Map<string, JointMate[]>();
    for (const mate of joints(project)) {
      const part = project.parts.find((p) => p.id === mate.b.partId);
      const place = assemblyPath(project, part?.assemblyId)[0]?.name ?? 'The robot itself';
      out.set(place, [...(out.get(place) ?? []), mate]);
    }
    return [...out];
  }, [project]);

  return (
    <Page lead={`How the parts hold together: ${plural(project.mates.length, 'mate')}, each putting one part onto a port of another. ${plural(all.length, 'of them is a joint', 'of them are joints')} — a mate that keeps one way to move, which is what the robot moves by.`}>
      <div className="pv-actions">
        <button className="btn primary" onClick={() => setWorkspace('assembly')}>
          <Orbit size={14} /> Pose them in the Robot place
        </button>
      </div>
      <Stats
        items={[
          { value: project.mates.length, label: 'mates' },
          { value: project.mates.length - all.length, label: 'fixed' },
          { value: all.filter((m) => m.joint.type !== 'prismatic').length, label: 'turning joints' },
          { value: all.filter((m) => m.joint.type === 'prismatic').length, label: 'sliding joints' },
          { value: all.filter((m) => m.joint.actuator).length, label: 'driven by a motor' },
        ]}
      />
      {byAssembly.map(([place, mates]) => (
        <Block key={place} title={place} aside={plural(mates.length, 'joint')}>
          {mates.map((mate) => {
            const { joint } = mate;
            const Icon = joint.type === 'prismatic' ? MoveVertical : RotateCw;
            return (
              <div key={mate.id} className="pv-row">
                <span className="pv-icon tone-motion">
                  <Icon size={15} />
                </span>
                <span className="pv-row-main">
                  <b>{joint.name}</b>
                  <span>
                    {name(mate.b.partId)} on {name(mate.a.partId)}
                    {joint.actuator ? ` · driven by ${joint.actuator}` : ' · moves freely'}
                  </span>
                </span>
                <Travel joint={joint} />
                <span className="pv-range">
                  {joint.type === 'continuous' ? 'Continuous' : `${joint.min}${jointUnit(joint).trim()} … ${joint.max}${jointUnit(joint).trim()}`}
                </span>
              </div>
            );
          })}
        </Block>
      ))}
      {!all.length && <div className="pv-card"><div className="pv-none">No joints yet: every mate holds its part fixed. An agent makes a joint with set_joint.</div></div>}
      <SimulationSensors />
    </Page>
  );
}
