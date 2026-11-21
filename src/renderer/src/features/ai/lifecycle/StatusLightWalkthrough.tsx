import { ArrowLeft, ArrowRight, CheckCircle2, CircleAlert, LoaderCircle, MapPin, Pause, Play, ScanLine } from 'lucide-react';
import { useEffect, useState } from 'react';
import { durationText } from '@core/ai/trial';
import type { StatusLightResult, StatusLightSample } from '@core/ai/statusLight';
import type { AiModel } from '@core/ai/types';
import type { Models } from '../useModels';
import { Flowchart } from './Flowchart';
import { StatusLightSamples } from './StatusLightSamples';
import { WalkthroughArt } from './WalkthroughArt';
import './lifecycle.css';

const steps = [
  { id: 'capture', title: 'Capture an image', subtitle: 'Use a camera frame', tag: 'Input', link: 'Image', tone: 'blue',
    detail: 'The camera provides an image of the status light. This example uses two included circuit-board images.',
    output: '32 × 32 RGB image' },
  { id: 'prepare', title: 'Prepare the pixels', subtitle: 'Split red, green and blue', tag: 'Prepare', link: 'RGB tensor', tone: 'cyan',
    detail: 'Robot Studio puts the red, green and blue channels in separate layers and scales each channel to a value from 0 to 1.',
    output: '1 × 3 × 32 × 32 numeric input' },
  { id: 'classify', title: 'Compare the colours', subtitle: 'Run the ONNX model', tag: 'Inference', link: 'Two scores', tone: 'violet',
    detail: 'The model averages the colour channels in the centre 6 × 6 pixels. Comparing red with green gives one score for each possible colour.',
    output: 'Green score and amber score' },
  { id: 'deliver', title: 'Return the label', subtitle: 'Give the robot a colour', tag: 'Output', tone: 'green',
    detail: 'The higher score gives the predicted colour. Robot code can use that label as an input to its next decision.',
    output: 'Light colour · Green or Amber' },
] as const;

export function StatusLightWalkthrough({ model, tools, onDeployment }: {
  model: AiModel;
  tools: Models;
  onDeployment(): void;
}) {
  const [sample, setSample] = useState<StatusLightSample>('green');
  const [step, setStep] = useState(0);
  const [play, setPlay] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<StatusLightResult | { failed: string } | null>(null);
  const runtime = tools.runtimes?.find((item) => item.formats.includes('onnx'));
  const finalStep = steps.length - 1;
  const answer = step === finalStep && result && !('failed' in result) ? result : undefined;
  const failure = result && 'failed' in result ? result.failed : undefined;

  useEffect(() => {
    if (play !== 'playing' || step === finalStep) return;
    const timer = window.setTimeout(() => {
      setStep(step + 1);
      if (step + 1 === finalStep) setPlay('idle');
    }, 1250);
    return () => window.clearTimeout(timer);
  }, [finalStep, play, step]);

  const select = (index: number) => {
    setPlay('idle');
    setStep(index);
  };
  const run = async () => {
    if (play === 'playing') { setPlay('paused'); return; }
    if (play === 'paused') { setPlay('playing'); return; }
    if (pending) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    setStep(reduced ? 2 : 0);
    setPlay(reduced ? 'idle' : 'playing');
    setPending(true);
    setResult(null);
    try {
      const response = await tools.runExample(model.id, sample);
      setResult(response);
      if ('failed' in response) { setPlay('idle'); setStep(2); }
      else if (reduced) setStep(finalStep);
    } finally {
      setPending(false);
    }
  };
  const current = steps[step]!;
  const resultLabel = play === 'playing' ? 'Pause example' : play === 'paused' ? 'Resume example' : pending ? 'Running example…' : answer ? 'Replay example' : 'Run example';

  return (
    <section className="ai-panel lc-walkthrough" aria-label="Status light walkthrough">
      <header className="lc-head">
        <div><h2>From camera to colour</h2><p>Follow a frame from the sample input to the colour the model returns.</p></div>
        <div className="lc-actions">
          <StatusLightSamples sample={sample} disabled={pending} onSample={(value) => { setSample(value); setResult(null); select(0); }} />
          <button type="button" className="btn primary" disabled={runtime?.installed === false || (pending && play === 'idle')} onClick={() => void run()}>
            {play === 'playing' ? <Pause size={15} /> : pending && play === 'idle' ? <LoaderCircle size={15} className="spin" /> : <Play size={15} />}
            {resultLabel}
          </button>
        </div>
      </header>
      <div className="lc-story-canvas">
        <Flowchart label="Example steps" mode="story" active={current.id} playing={play === 'playing'}
          nodes={steps.map((item) => ({ ...item, art: <WalkthroughArt kind={item.id} sample={sample} resolved={!!answer} /> }))}
          onSelect={(id) => select(steps.findIndex((item) => item.id === id))} />
      </div>
      <div className="lc-story-inspector">
        <div><small>Step {step + 1} of {steps.length}</small><h3>{current.title}</h3><p>{current.detail}</p></div>
        <div className={`lc-story-handoff${answer ? ' success' : ''}`} role={answer ? 'status' : undefined}>
          {answer ? <CheckCircle2 size={20} aria-hidden /> : <ScanLine size={20} aria-hidden />}
          <div>
            <small>{answer ? 'Local inference result' : step === finalStep ? 'Expected model output' : 'Passed to the next step'}</small>
            <strong>{answer?.label ?? current.output}</strong>
            {answer && <small>{durationText(answer.trial.median_ms)} model call</small>}
          </div>
        </div>
      </div>
      {(failure || runtime?.problem) && <p className="ai-finding error" role="alert"><CircleAlert size={15} />{failure ?? runtime?.problem}</p>}
      <footer className="lc-footer">
        <div className="lc-actions">
          <button type="button" className="btn" disabled={step === 0} onClick={() => select(step - 1)}><ArrowLeft size={15} /> Previous step</button>
          <button type="button" className="btn" disabled={step === finalStep} onClick={() => select(step + 1)}>Next step <ArrowRight size={15} /></button>
        </div>
        <button type="button" className="btn ghost" onClick={onDeployment}><MapPin size={15} /> Choose a deployment target</button>
      </footer>
    </section>
  );
}
