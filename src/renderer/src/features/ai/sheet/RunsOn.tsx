import { CircleOff, Cpu } from 'lucide-react';
import { useEffect, useState } from 'react';
import { modelHosts, weightsGB } from '@core/ai/models';
import type { AiModel, ModelNeeds } from '@core/ai/types';
import { useApp, useLookup } from '@/state/store';
import type { Models } from '../useModels';

const gb = (value: number): string => (value < 1 / 1024 ? 'under 1 MB' : value < 0.1 ? `${Math.round(value * 1024)} MB` : `${Number(value.toFixed(2))} GB`);

/** A need of the model as a number field: saved on leaving it, cleared when left empty. */
function Need({ label, hint, value, onSave }: { label: string; hint: string; value: number | undefined; onSave(next: number | null): void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => setText(value === undefined ? '' : String(value)), [value]);
  const save = () => {
    const next = text.trim() === '' ? null : Number(text);
    if (next !== null && !(Number.isFinite(next) && next > 0)) return setText(value === undefined ? '' : String(value));
    if ((next ?? undefined) !== value) onSave(next);
  };
  return (
    <label className="ai-need" title={hint}>
      <span>{label}</span>
      <input className="input num" inputMode="decimal" value={text} placeholder="not stated" onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <small>GB</small>
    </label>
  );
}

/** Where the model runs: one computer of the robot, chosen among those that can run one, and what the model takes of it. */
export function RunsOn({ model, tools }: { model: AiModel; tools: Models }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const hosts = modelHosts(project, lookup);
  const host = hosts.find((p) => p.id === model.runsOn);
  const memory = host ? lookup(host.moduleId)?.compute?.memory?.size_GB : undefined;
  const least = weightsGB(model);
  const takes = model.needs?.memory_GB ?? least;
  const setNeed = (key: keyof ModelNeeds, value: number | null) => {
    const { [key]: _old, ...rest } = model.needs ?? {};
    const needs = { ...rest, ...(value !== null ? { [key]: value } : {}) };
    void tools.set(model.id, { needs: Object.keys(needs).length ? needs : null });
  };
  return (
    <section className="ai-block" id="ai-block-computer">
      <h3>Where it runs</h3>
      {hosts.length === 0 ? (
        <p className="ai-quiet">The robot has no computer that could run a model yet. Add a controller or an AI computer to it (Robot → Add), then choose it here.</p>
      ) : (
        <div className="ai-hosts" role="radiogroup" aria-label="The computer it runs on">
          <button role="radio" aria-checked={!host} className={`ai-host${!host ? ' on' : ''}`} onClick={() => void tools.set(model.id, { runsOn: null })}>
            <CircleOff size={16} />
            <span>
              <b>Not on the robot</b>
              <small>Kept in the project only</small>
            </span>
          </button>
          {hosts.map((part) => {
            const def = lookup(part.moduleId);
            const size = def?.compute?.memory?.size_GB;
            return (
              <button key={part.id} role="radio" aria-checked={part.id === host?.id} className={`ai-host${part.id === host?.id ? ' on' : ''}`} onClick={() => void tools.set(model.id, { runsOn: part.id })}>
                <Cpu size={16} />
                <span>
                  <b>{part.name}</b>
                  <small>
                    {part.id} · {def?.name}
                    {size !== undefined ? ` · ${size} GB` : ''}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {host && (
        <div className="ai-budget">
          {memory !== undefined ? (
            <div className="ai-meter" title="The memory this model takes, of the memory this computer has">
              <div className={`ai-meter-bar${takes > memory ? ' over' : ''}`}>
                <i style={{ width: `${Math.min(100, Math.max(1.5, (takes / memory) * 100))}%` }} />
              </div>
              <span>
                {model.needs?.memory_GB !== undefined ? 'Takes' : 'Takes at least'} <b>{gb(takes)}</b> of {memory} GB
              </span>
            </div>
          ) : (
            <p className="ai-quiet">{host.name} states no memory, so Robot Studio cannot say whether the model fits it.</p>
          )}
          <div className="ai-needs">
            <Need label="Memory when it runs" hint="What the model takes of the computer's memory once it is loaded and running" value={model.needs?.memory_GB} onSave={(v) => setNeed('memory_GB', v)} />
            <Need label="Accelerator memory" hint="Memory of the accelerator it runs on, when that has memory of its own" value={model.needs?.accelerator_memory_GB} onSave={(v) => setNeed('accelerator_memory_GB', v)} />
          </div>
          {model.needs?.memory_GB === undefined && <p className="ai-quiet">Not stated: the size of its weights ({gb(least)}) is taken as the least it needs. Loaded, a model takes more — say the real figure when you know it.</p>}
        </div>
      )}
    </section>
  );
}
