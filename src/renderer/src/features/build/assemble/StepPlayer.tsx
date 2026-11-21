import { ArrowLeft, ArrowRight, ArrowUpRight, Crosshair, Pause, Play, RotateCcw, Wrench } from 'lucide-react';
import { useId, useMemo } from 'react';
import type { WrittenStep } from '@core/build';
import { useApp, useLookup } from '@/state/store';
import { ScenePicture, sceneParts, stepScene } from '../ScenePicture';
import { StepParts } from './StepParts';
import type { AssemblyPlayback } from './useAssemblyPlayback';

export function StepPlayer({ steps, playback }: { steps: WrittenStep[]; playback: AssemblyPlayback }) {
  const heading = useId();
  const { index, playing, seek, toggle, pause } = playback;
  const step = steps[index];
  if (!step) return null;
  const last = index === steps.length - 1;
  const PlaybackIcon = playing ? Pause : last && steps.length > 1 ? RotateCcw : Play;
  const playbackLabel = playing ? 'Pause' : last && steps.length > 1 ? 'Replay' : 'Play';

  return (
    <article className="as-player" aria-labelledby={heading}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') seek(index + 1);
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') seek(index - 1);
        else return;
        event.preventDefault();
      }}>
      <header className="as-player-head">
        <div className="as-current" aria-live={playing ? 'off' : 'polite'}>
          <span className="as-step-position">Step {index + 1} of {steps.length}</span>
          <h2 id={heading}>{step.title}</h2>
        </div>
        <div className="as-transport" role="group" aria-label="Assembly playback">
          <button type="button" className="btn" aria-label="Previous step" disabled={index === 0} title={steps[index - 1]?.title} onClick={() => seek(index - 1)}>
            <ArrowLeft size={15} /> Previous
          </button>
          <button type="button" className="btn primary" disabled={steps.length < 2} onClick={toggle}>
            <PlaybackIcon size={15} /> {playbackLabel}
          </button>
          <button type="button" className="btn" aria-label="Next step" disabled={last} title={steps[index + 1]?.title} onClick={() => seek(index + 1)}>
            Next <ArrowRight size={15} />
          </button>
        </div>
        <progress className="as-progress" value={index + 1} max={steps.length} aria-label="Position in assembly sequence" />
      </header>
      <div className="as-step-body">
        <StepPreview step={step} pause={pause} />
        <StepParts key={step.id} kit={step.kit} onOpen={pause} />
      </div>
    </article>
  );
}

function StepPreview({ step, pause }: { step: WrittenStep; pause(): void }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const openWindow = useApp((s) => s.openWindow);
  const lookup = useLookup();
  const scene = useMemo(() => {
    const { ids, ghosts, where } = stepScene(project, step);
    return { ids, ghosts, where, showKey: sceneParts(project, lookup, ids, ghosts).some((part) => part.ghost) };
  }, [project, lookup, step]);
  const { assemblyId } = step;
  const showInstructions = step.text || step.tools.length || step.parts.length || assemblyId;

  return (
    <div className="as-step-layout">
      <figure className="as-hero" aria-label="Assembly view">
        <ScenePicture ids={scene.ids} ghosts={scene.ghosts} width={560} height={300} title={step.title} />
        {(scene.where || scene.showKey) && (
          <figcaption>
            {scene.where && <span>{scene.where}</span>}
            {scene.showKey && <span className="as-scene-key"><span>Fitted in this step</span><span>Assembly context</span></span>}
          </figcaption>
        )}
      </figure>
      {!!showInstructions && (
        <div className="as-instructions">
          {step.text && <p>{step.text}</p>}
          {step.tools.length > 0 && (
            <div className="as-tools" aria-label="Tools for this step">
              <Wrench size={14} aria-hidden="true" />
              {step.tools.map((tool) => <span className="as-tool" key={tool}>{tool}</span>)}
            </div>
          )}
          {(assemblyId || step.parts.length > 0) && (
            <div className="as-step-links">
              {assemblyId && step.assembly && (
                <button type="button" className="btn sm ghost" title="Open this sub-assembly in its own window" onClick={() => { pause(); openWindow({ assembly: assemblyId }); }}>
                  {step.assembly} <ArrowUpRight size={13} />
                </button>
              )}
              {step.parts.length > 0 && (
                <button type="button" className="btn sm ghost" title="Select these parts in the robot" onClick={() => { pause(); select(step.parts); setWorkspace('assembly'); }}>
                  <Crosshair size={14} /> Show in Robot
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
