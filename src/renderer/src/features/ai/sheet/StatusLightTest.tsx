import { ArrowRight, Camera, ChartNoAxesCombined, CircleAlert, Cpu, Link2, Loader2, Play } from 'lucide-react';
import { useState } from 'react';
import { STATUS_LIGHT_SAMPLES, statusLightImage, type StatusLightResult, type StatusLightSample } from '@core/ai/statusLight';
import { durationText, runtimeText } from '@core/ai/trial';
import type { AiModel } from '@core/ai/types';
import type { Models } from '../useModels';

const colourLabel: Record<StatusLightSample, string> = { green: 'Green light', amber: 'Amber light' };
const images = Object.fromEntries(STATUS_LIGHT_SAMPLES.map((sample) => [sample, statusLightImage(sample)]));
const flow = [{ Icon: Camera, text: 'Sample image' }, { Icon: Cpu, text: 'Status light classifier' }, { Icon: ChartNoAxesCombined, text: 'Light colour' }];

export function StatusLightTest({ model, tools, onAssign }: { model: AiModel; tools: Models; onAssign(): void }) {
  const [sample, setSample] = useState<StatusLightSample>('green');
  const [result, setResult] = useState<StatusLightResult | { failed: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const runtime = tools.runtimes?.find((item) => item.formats.includes('onnx'));
  const answer = result && !('failed' in result) ? result : null;
  const run = async () => {
    setResult(null);
    setBusy(true);
    try {
      setResult(await tools.runExample(model.id, sample));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ol className="ai-example-flow" aria-label="Sample image to model to light colour">
        {flow.map(({ Icon, text }, index) => <li key={text}>{index > 0 && <ArrowRight className="ai-flow-arrow" size={13} aria-hidden />}<span className="ai-flow-node"><Icon size={15} aria-hidden />{text}</span></li>)}
      </ol>
      <div className="ai-two-columns ai-example-columns">
        <section className="ai-panel ai-example-input">
          <header><h2>Input</h2><span className="ai-status">Sample image</span></header>
          <div className="ai-example-image"><img src={images[sample]} alt={colourLabel[sample] + ' on a sample circuit board'} /></div>
          <div className="ai-example-picks" role="group" aria-label="Sample image">
            {STATUS_LIGHT_SAMPLES.map((item) => (
              <button className="btn" key={item} aria-pressed={item === sample} disabled={busy} onClick={() => { setSample(item); setResult(null); }}>
                <span className={'ai-sample-dot ' + item} aria-hidden />{colourLabel[item]}
              </button>
            ))}
          </div>
          <div className="ai-example-actions">
            <button className="btn primary" disabled={busy || runtime?.installed === false} onClick={() => void run()}>
              {busy ? <Loader2 size={15} className="spin" aria-hidden /> : <Play size={15} aria-hidden />}
              {busy ? 'Running…' : 'Run test'}
            </button>
            <span className="ai-status">This computer · CPU</span>
          </div>
          {runtime?.problem && <p className="ai-finding error" role="alert"><CircleAlert size={15} aria-hidden />{runtime.problem}</p>}
        </section>
        <section className="ai-panel ai-example-result">
          <h2>Result</h2>
          <div role="status">
            {busy ? <p>Running the selected image…</p> : answer ? <>
              <span className="ai-status ok">Local inference complete</span>
              <strong className="ai-example-label">{answer.label}</strong>
              <p>Predicted light colour · {durationText(answer.trial.median_ms)} per call</p>
            </> : result && 'failed' in result ? <p className="ai-finding error">{result.failed}</p>
              : <p>Choose a sample and run the test to see the predicted light colour.</p>}
          </div>
          {answer && <>
            <button className="btn" onClick={onAssign}><Link2 size={14} aria-hidden /> Use on robot</button>
            <details>
              <summary>Model scores and runtime</summary>
              <dl>
                <dt>Green score</dt><dd>{answer.scores.green.toFixed(3)}</dd>
                <dt>Amber score</dt><dd>{answer.scores.amber.toFixed(3)}</dd>
                <dt>Load time</dt><dd>{durationText(answer.trial.load_ms)}</dd>
              <dt>Runtime</dt><dd>{runtimeText(answer.trial.runtime)}</dd>
              </dl>
            </details>
          </>}
        </section>
      </div>
    </>
  );
}
