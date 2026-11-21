import { Activity, ArrowRight, Boxes, ClipboardList, MapPin, Pause, Play, SlidersHorizontal, Upload } from 'lucide-react';
import { useState } from 'react';
import { supportsDeployment } from '@core/ai/deployment';
import { listAiDestinations, selectedAiDestination, type AiDestination } from '@core/ai/destinations';
import { AI_FORMAT_INFO, bytesText, modelBytes, originText } from '@core/ai/models';
import { isStatusLightExample } from '@core/ai/statusLight';
import { durationText, trialCurrent } from '@core/ai/trial';
import type { AiModel } from '@core/ai/types';
import { dispatch, useApp } from '@/state/store';
import type { Models } from '../useModels';
import { DestinationDialog } from './DestinationDialog';
import { DeploymentStatus, DeploymentTestPhase, DeployPhase, DestinationPhase, Facts, MonitorPhase, PhaseHeading } from './DeploymentPhases';
import { Flowchart } from './Flowchart';
import { useDeployment } from './useDeployment';
import './lifecycle.css';

const phases = [
  { id: 'prepare', title: 'Prepare', tone: 'blue', icon: ClipboardList },
  { id: 'optimize', title: 'Optimize', tone: 'cyan', icon: SlidersHorizontal },
  { id: 'target', title: 'Choose target', tone: 'violet', icon: MapPin },
  { id: 'deploy', title: 'Deploy', tone: 'blue', icon: Upload },
  { id: 'test', title: 'Test', tone: 'amber', icon: Boxes },
  { id: 'monitor', title: 'Monitor', tone: 'green', icon: Activity },
] as const;
type Phase = (typeof phases)[number]['id'];
type NewDestination = { kind: AiDestination['kind']; access?: AiDestination['access'] };

export function LifecyclePanel({ model, tools, initialDestinationKind }: {
  model: AiModel; tools: Models; initialDestinationKind?: AiDestination['kind'];
}) {
  const project = useApp((state) => state.project)!;
  const filePath = useApp((state) => state.filePath);
  const [phase, setPhase] = useState<Phase>('target');
  const [playing, setPlaying] = useState(false);
  const [creating, setCreating] = useState<NewDestination | null>(initialDestinationKind ? { kind: initialDestinationKind } : null);
  const [selecting, setSelecting] = useState(false);
  const destinations = listAiDestinations(project);
  const destination = selectedAiDestination(project, model);
  const sample = isStatusLightExample(model);
  const runtime = tools.runtimes?.find((item) => item.formats.includes('onnx'));
  const missing = Boolean(tools.state?.missing[model.id]?.length || model.missing?.length);
  const runnable = supportsDeployment(destination);
  const supported = sample && runnable;
  const blocked = !runnable ? 'This destination is recorded in the project. Deploy from Robot Studio to this computer locally or over its private network.'
    : !sample ? 'Deployment on this computer supports the bundled Status light classifier.'
    : missing ? 'The model artifact is missing. Add the offline example again before deploying.'
    : runtime?.installed === false ? runtime.problem ?? 'ONNX Runtime is unavailable on this computer.'
    : undefined;
  const deployment = useDeployment({ id: model.id, destinationId: destination.id, projectId: project.id, projectPath: filePath }, sample, supported);
  const serving = deployment.state?.status === 'serving';
  const training = project.aiRuns?.find((run) => run.model === model.id);
  const currentTrial = trialCurrent(model) ? model.trial : undefined;

  const currentProject = () => {
    const open = useApp.getState();
    return open.project?.id === project.id && open.filePath === filePath;
  };
  const select = async (id: string) => {
    if (selecting || !currentProject()) return false;
    if (id === destination.id) return true;
    setSelecting(true);
    try {
      return Boolean(await dispatch({ type: 'ai.destination.select', model: model.id, destination: id }, filePath)) && currentProject();
    } finally {
      setSelecting(false);
    }
  };

  const save = async (target: AiDestination) => {
    if (!currentProject() || !await dispatch({ type: 'ai.destination.set', destination: target }, filePath) || !currentProject()) return false;
    await select(target.id);
    return true;
  };

  const subtitles = {
    prepare: training ? training.name : sample ? 'Bundled example' : originText(model.origin),
    optimize: 'Original artifact',
    target: destination.name,
    deploy: serving ? 'Serving' : deployment.state?.status === 'stopped' ? 'Stopped' : 'Release status',
    test: deployment.result ? deployment.result.label : 'Deployed sample',
    monitor: deployment.state?.monitoring ? 'Sampling' : 'Health and timing',
  };
  const phaseContent = () => {
    switch (phase) {
      case 'prepare': return <>
        <PhaseHeading icon={ClipboardList} title="Prepare the model">Review the artifact and the evidence available for this model.</PhaseHeading>
        <Facts items={[
          ['Source', originText(model.origin)],
          ...(training ? [['Training run', training.name] as const] : []),
          ['Artifact', model.main],
          ['Format', AI_FORMAT_INFO[model.format].label],
          ['Size', bytesText(modelBytes(model))],
          ['Local inference', currentTrial ? durationText(currentTrial.call_ms) + ' per call' : 'Awaiting a local test'],
        ]} />
        <button type="button" className="btn primary lc-next" onClick={() => setPhase('target')}>Choose where it runs <ArrowRight size={15} /></button>
      </>;
      case 'optimize': return <>
        <PhaseHeading icon={SlidersHorizontal} title="Review the artifact variant">This deployment uses the original artifact and verifies its checksum.</PhaseHeading>
        <Facts items={[
          ['Variant', 'Original'],
          ['Format', AI_FORMAT_INFO[model.format].label],
          ['Precision', model.precision ?? 'Unspecified'],
          ['Size', bytesText(modelBytes(model))],
        ]} />
        <button type="button" className="btn primary lc-next" onClick={() => setPhase('target')}>Choose where it runs <ArrowRight size={15} /></button>
      </>;
      case 'target': return <DestinationPhase model={model} destinations={destinations} destination={destination} example={sample}
        blocked={blocked} disabled={selecting || !!deployment.busy || !deployment.connected} onSelect={(id) => void select(id)}
        onAdd={(kind, access) => setCreating({ kind, access })} onContinue={() => setPhase('deploy')} />;
      case 'deploy': return <DeployPhase model={model} destination={destination} deployment={deployment} blocked={blocked} onTest={() => setPhase('test')} />;
      case 'test': return <DeploymentTestPhase deployment={deployment} supported={supported} />;
      case 'monitor': return <MonitorPhase deployment={deployment} />;
    }
  };

  const problem = deployment.problem ?? deployment.state?.problem;
  return (
    <div className="lc-lifecycle">
      <section className="ai-panel lc-phase-map" aria-label="Model lifecycle">
        <header className="lc-head">
          <h2>Model lifecycle</h2>
          <button type="button" className="btn" aria-pressed={playing} onClick={() => setPlaying(!playing)}>
            {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? 'Pause sequence' : 'Play sequence'}
          </button>
        </header>
        <Flowchart label="Lifecycle stages" mode="lifecycle" active={phase} playing={playing}
          nodes={phases.map(({ id, title, tone, icon: Icon }) => ({ id, title, tone, subtitle: subtitles[id], art: <Icon size={18} /> }))}
          onSelect={(id) => setPhase(id as Phase)} />
      </section>
      <div className="lc-deployment-grid">
        <section className="ai-panel lc-phase" key={destination.id} aria-label="Deployment stage">
          {phaseContent()}
          {problem && <p className="ai-finding error" role="alert">{problem}</p>}
        </section>
        <DeploymentStatus destination={destination} deployment={deployment} ready={supported} />
      </div>
      {creating && <DestinationDialog existing={destinations} initial={creating.kind} initialAccess={creating.access}
        onSave={save} onClose={() => setCreating(null)} />}
    </div>
  );
}
