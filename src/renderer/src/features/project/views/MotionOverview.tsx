import { Play, Repeat } from 'lucide-react';
import { flowLanes } from '@core/flow';
import { joints } from '@core/joints';
import { motionDuration, motionJoints } from '@core/motion';
import { useApp } from '@/state/store';
import { Block, FileLink, Page, Stats, fileOf, plural, type OverviewProps } from './blocks';
import { InputCaps } from './ControlsOverview';

const STEP_KIND = { start: 'Starts', step: 'Step', end: 'Ends' };
const seconds = (s: number): string => `${Math.round(s * 100) / 100} s`;

/** A motion file: how long it is, its moments on a time line, the steps it is told in and the code behind each, the joints it moves and what plays it. */
export function MotionOverview({ file, listing, go }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  const setPlayingMotion = useApp((s) => s.setPlayingMotion);
  const motion = project.motions.find((m) => m.id === file.id);
  if (!motion) return <Page lead="This motion is no longer in the project.">{null}</Page>;

  const duration = motionDuration(motion) || 1;
  const names = new Map(joints(project).map((m) => [m.id, m.joint.name]));
  const moved = motionJoints(motion);
  const steps = motion.flow?.steps ?? [];
  // A row for each lane its actions run on (brief 197): what happens at the same time stands together.
  const lanes = flowLanes(motion).map((lane) => ({ name: lane.name, steps: lane.steps.map((k) => steps[k]).filter((s) => s.span) })).filter((lane) => lane.steps.length);
  const playedBy = project.controls.filter((c) => c.action.kind === 'motion' && c.action.motion === motion.id);
  const at = (t: number) => `${(Math.min(duration, Math.max(0, t)) / duration) * 100}%`;
  const play = () => {
    setPlayingMotion(motion.id);
    setWorkspace('motion');
  };

  return (
    <Page lead={`${motion.name}: the robot's joints over ${seconds(motionDuration(motion))}${motion.loop ? ', played again and again' : ''}. Between two moments every joint moves evenly.`}>
      <div className="pv-actions">
        <button className="btn primary" onClick={play}>
          <Play size={14} /> Play it in Motion
        </button>
      </div>
      <Stats
        items={[
          { value: seconds(motionDuration(motion)), label: 'long' },
          { value: motion.keyframes.length, label: 'moments' },
          { value: moved.length, label: 'joints move' },
          { value: steps.length || '—', label: 'flow steps' },
          { value: motion.loop ? 'Repeats' : 'Once', label: 'plays' },
        ]}
      />

      <Block title="Time line" aside={motion.loop ? <><Repeat size={11} /> repeats</> : undefined}>
        <div className="pv-timeline">
          {lanes.map((lane) => (
            <div key={lane.name} className="pv-spans" title={lane.name}>
              {lane.steps.map((step, i) => (
                <span key={i} className={`pv-span kind-${step.kind}`} style={{ left: at(step.span![0]), width: `calc(${at(step.span![1])} - ${at(step.span![0])})` }} title={`${lane.name} · ${step.title}: ${seconds(step.span![0])} – ${seconds(step.span![1])}`}>
                  {step.title}
                </span>
              ))}
            </div>
          ))}
          <div className="pv-track">
            {motion.keyframes.map((k, i) => (
              <span key={i} className="pv-tick" style={{ left: at(k.at) }} title={`${seconds(k.at)} · ${plural(Object.keys(k.joints).length, 'joint')}`} />
            ))}
          </div>
          <div className="pv-scale">
            <span>0 s</span>
            <span>{seconds(motionDuration(motion))}</span>
          </div>
        </div>
      </Block>

      {steps.length > 0 && (
        <Block title="As a flow" aside="what the robot does, and the code that does it">
          {steps.map((step, i) => (
            <div key={i} className="pv-row">
              <span className={`pv-step kind-${step.kind}`}>{step.kind === 'step' ? steps.slice(0, i + 1).filter((s) => s.kind === 'step').length : STEP_KIND[step.kind]}</span>
              <span className="pv-row-main">
                <b>{step.title}</b>
                {(step.lane || step.detail) && <span>{[step.lane, step.detail].filter(Boolean).join(' · ')}</span>}
              </span>
              {step.span && <span className="pv-sub">{`${seconds(step.span[0])} – ${seconds(step.span[1])}`}</span>}
              {step.code && (
                <FileLink path={fileOf.code(listing, step.code.partId, step.code.path)} go={go} title="The code behind this step">
                  <span className="mono">{step.code.path}</span>
                </FileLink>
              )}
            </div>
          ))}
        </Block>
      )}

      <Block title="Joints it moves" flat>
        <div className="pv-tags">
          {moved.map((id) => (
            <span key={id} className="pv-tag">
              {names.get(id) ?? id}
            </span>
          ))}
          {!moved.length && <span className="pv-none">None yet.</span>}
        </div>
      </Block>

      {playedBy.length > 0 && (
        <Block title="Played by" flat>
          <div className="pv-tags">
            {playedBy.map((control) => (
              <FileLink key={control.id} path={fileOf.kind(listing, 'controls')} go={go}>
                <InputCaps inputs={control.input ? [control.input] : []} /> {control.label ?? motion.name}
              </FileLink>
            ))}
          </div>
        </Block>
      )}
    </Page>
  );
}
