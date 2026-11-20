import { AlertTriangle, Loader2, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AI_FORMAT_INFO } from '@core/ai/models';
import { TRIAL_FILLS, TRIAL_FILL_INFO, durationText, memoryText, openSizes, rateText, trialCurrent, type TrialFill, type TrialOutput, type TrialResult } from '@core/ai/trial';
import type { AiModel } from '@core/ai/types';
import type { Models } from '../useModels';

const shown = (value: number | string): string => (typeof value === 'number' ? String(Number(value.toPrecision(4))).replace(/-/g, '−') : value);

const filled = (fill: TrialResult['inputs'][number]['fill']): string => (fill === 'given' ? 'as given' : `with ${fill === 'random' ? 'random numbers' : fill}`);
/** What the model was fed, in a line: input by input, or all of them at once when there are many and they were fed alike. */
function fed(result: TrialResult): string {
  const { inputs } = result;
  if (inputs.length > 2 && inputs.every((i) => i.fill === inputs[0]!.fill)) return `its ${inputs.length} inputs ${filled(inputs[0]!.fill)}`;
  return inputs.map((i) => `${i.name} [${i.shape.join(', ')}] ${filled(i.fill)}`).join(', ');
}

function Output({ output }: { output: TrialOutput }) {
  const more = output.count - output.preview.length;
  return (
    <li className={output.nonFinite ? 'bad' : ''}>
      <div>
        <b>{output.name}</b>
        <span>
          {output.dtype} [{output.shape.join(', ')}]
        </span>
        {output.min !== undefined && (
          <small>
            {shown(output.min)} to {shown(output.max!)}, mean {shown(output.mean!)}
          </small>
        )}
      </div>
      <code>
        {output.preview.map(shown).join('  ')}
        {more > 0 ? `  … ${more.toLocaleString('en')} more` : ''}
      </code>
      {output.nonFinite > 0 && (
        <p>
          <AlertTriangle size={13} /> {output.nonFinite.toLocaleString('en')} of its numbers {output.nonFinite === 1 ? 'is' : 'are'} not finite (NaN or infinite): the model is broken for this input.
        </p>
      )}
    </li>
  );
}

/**
 * Trying the model here (package AI3): run it on this computer to see that it loads, what comes out and what a call
 * costs. The figures are this computer's, and the block says so: they are a check, never the robot's latency.
 */
export function TryIt({ model, tools }: { model: AiModel; tools: Models }) {
  const [fill, setFill] = useState<TrialFill>('random');
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TrialResult | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const runtime = tools.runtimes?.find((r) => r.formats.includes(model.format));
  const open = openSizes(model);
  const kept = model.trial;
  const mainSha = model.files.find((f) => f.path === model.main)?.sha256;

  // The whole result of the last run is the server's, until the app closes: another window or an agent may have made it.
  useEffect(() => {
    setResult(null);
    setFailed(null);
  }, [model.id]);
  useEffect(() => {
    let live = true;
    void tools.trialOf(model.id).then((state) => live && setResult(state?.result && state.current ? state.result : null));
    return () => {
      live = false;
    };
  }, [model.id, kept?.at, mainSha]);

  const run = async () => {
    setBusy(true);
    setFailed(null);
    const given = Object.fromEntries(open.map((name) => [name, Math.max(1, Math.round(Number(sizes[name] ?? 1)) || 1)]));
    const answer = await tools.tryIt(model.id, { fill, ...(open.length ? { sizes: given } : {}) });
    if ('failed' in answer) setFailed(answer.failed);
    else setResult(answer);
    setBusy(false);
  };

  if (!tools.runtimes) return null;
  if (!runtime) {
    return (
      <section className="ai-block" id="ai-block-trial">
        <h3>Try it here</h3>
        <p className="ai-quiet">
          Robot Studio runs {[...new Set(tools.runtimes.flatMap((r) => r.formats))].map((f) => AI_FORMAT_INFO[f].label).join(', ')} models on this computer. This one is {AI_FORMAT_INFO[model.format].label}: it is kept and goes onto the robot as it is, and is tried on the computer it is for.
        </p>
      </section>
    );
  }

  const stale = !!kept && !trialCurrent(model);
  const tiles = result
    ? [
        { label: 'A call', value: durationText(result.median_ms), note: rateText(result.median_ms) },
        { label: 'Loads in', value: durationText(result.load_ms), note: `first call ${durationText(result.first_ms)}` },
        { label: 'Memory', value: memoryText(result.memory.model_MB), note: 'the runtime included' },
      ]
    : kept
      ? [
          { label: 'A call', value: durationText(kept.call_ms), note: rateText(kept.call_ms) },
          { label: 'Loads in', value: durationText(kept.load_ms), note: undefined },
          { label: 'Memory', value: memoryText(kept.memory_MB), note: 'the runtime included' },
        ]
      : null;

  return (
    <section className="ai-block" id="ai-block-trial">
      <h3>Try it here</h3>
      {!runtime.installed ? (
        <p className="ai-finding info">
          <AlertTriangle size={14} /> {runtime.problem}
        </p>
      ) : (
        <div className="ai-try">
          <div className="ai-try-bar">
            <button className="btn primary" disabled={busy} onClick={() => void run()} title="Load the model on this computer and call it">
              {busy ? <Loader2 size={14} className="spin" /> : <Play size={14} />} {busy ? 'Running…' : kept ? 'Run again' : 'Run it'}
            </button>
            <label className="ai-try-field">
              <span>Fed with</span>
              <div className="seg" role="radiogroup" aria-label="What its inputs are filled with">
                {TRIAL_FILLS.map((key) => (
                  <button type="button" key={key} role="radio" aria-checked={fill === key} className={fill === key ? 'on' : ''} title={TRIAL_FILL_INFO[key].what} onClick={() => setFill(key)}>
                    {TRIAL_FILL_INFO[key].label}
                  </button>
                ))}
              </div>
            </label>
            {open.map((name) => (
              <label key={name} className="ai-try-field" title="A size the model leaves open: how many it is given in this run">
                <span>{name === '?' ? 'open size' : name}</span>
                <input className="input num" inputMode="numeric" value={sizes[name] ?? '1'} onChange={(e) => setSizes({ ...sizes, [name]: e.target.value.replace(/[^\d]/g, '') })} />
              </label>
            ))}
          </div>

          {failed && (
            <p className="ai-finding error">
              <AlertTriangle size={14} /> {failed}
            </p>
          )}
          {stale && (
            <p className="ai-finding">
              <AlertTriangle size={14} /> Its file changed since this was measured. Run it again.
            </p>
          )}
          {tiles && (
            <div className={`ai-facts three${stale ? ' stale' : ''}`}>
              {tiles.map((tile) => (
                <div key={tile.label} className="ai-fact">
                  <small>{tile.label}</small>
                  <b>{tile.value}</b>
                  {tile.note && <span>{tile.note}</span>}
                </div>
              ))}
            </div>
          )}
          {result && (
            <>
              <ul className="ai-outputs">
                {result.outputs.map((output) => (
                  <Output key={output.name} output={output} />
                ))}
              </ul>
              <p className="ai-quiet">
                Fed {fed(result)}; {result.runs} timed call{result.runs === 1 ? '' : 's'} after the first.
              </p>
            </>
          )}
          <p className="ai-quiet">
            {result || kept ? (
              <>
                Measured on this computer — {result?.machine.cpu ?? kept!.machine} — with {result ? `${result.runtime.name} ${result.runtime.version}, ${result.runtime.threads} thread${result.runtime.threads === 1 ? '' : 's'} of its processor` : kept!.runtime}, {new Date((result ?? kept!).at).toLocaleString()}. The robot&apos;s computer will differ: this shows that the model loads and answers, not how fast it is there.
                {!result && ' Run it again to see what comes out.'}
              </>
            ) : (
              <>
                Loads the model with {runtime.name} {runtime.version} on {runtime.provider} and calls it: that it loads, what comes out, and what a call costs here. The robot&apos;s computer will differ.
              </>
            )}
          </p>
        </div>
      )}
    </section>
  );
}
