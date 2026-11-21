import { useRef, useState } from 'react';
import { fitActuatorStep, type ActuatorStep } from '@core/actuatorStep';
import { MAX_ACTUATOR_DELAY_S, type ActuatorProfile } from '@core/actuators';
import type { PartInstance } from '@core/types';
import { client } from '@/state/api';
import { historyScope } from '@/state/store';
import { ModelEditor } from '@/features/simulation/ModelEditor';
import { actuatorDraft, draftProfile, fieldsForMode, MODE_NAME, SOURCE_NAME, type ActuatorDraft } from './actuatorFields';

const MAX_STEP_BYTES = 1024 * 1024;

export function ActuatorEditor({ part, profile, close }: { part: PartInstance; profile: ActuatorProfile | null; close(): void }) {
  const original = useRef(JSON.stringify(part.actuator));
  const changed = original.current !== JSON.stringify(part.actuator);
  const [draft, setDraft] = useState(() => actuatorDraft(profile));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fit, setFit] = useState<{ draft: ActuatorDraft; result: ReturnType<typeof fitActuatorStep> } | null>(null);
  const preview = fit?.draft === draft ? fit.result : null;

  function edit(patch: Partial<ActuatorDraft>): void {
    setError('');
    setDraft((before) => ({
      ...before,
      ...(before.source.kind === 'identified' ? { source: { kind: 'assumed', reference: '' } as const } : {}),
      ...patch,
    }));
  }

  async function previewFit(): Promise<void> {
    if (!file || pending) return;
    setPending(true);
    setError('');
    setFit(null);
    try {
      if (file.size > MAX_STEP_BYTES) throw new Error('Choose a step recording of at most 1 MiB.');
      const step = JSON.parse(await file.text()) as ActuatorStep;
      setFit({ draft, result: fitActuatorStep(draftProfile(draft), step) });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function save(next: ActuatorProfile | null): Promise<void> {
    if (pending || changed) return;
    setPending(true);
    setError('');
    try {
      await client.call('dispatch', { cmd: { type: 'actuator.set', partId: part.id, profile: next }, scope: historyScope() });
      close();
    } catch (cause) {
      setError((cause as Error).message);
      setPending(false);
    }
  }

  return (
    <ModelEditor title="Configure actuator model" close={close} pending={pending}
      onSubmit={(event) => {
        event.preventDefault();
        try { void save(draftProfile(draft)); }
        catch (cause) { setError((cause as Error).message); }
      }}
      actions={<>
        {part.actuator && <button type="button" className="btn ghost" disabled={pending || changed} onClick={() => void save(null)}>Clear override</button>}
        <span className="grow" />
        <button type="button" className="btn" disabled={pending} onClick={close}>Cancel</button>
        <button type="submit" className="btn primary" disabled={pending || changed}>Save model</button>
      </>}>
      <p>{part.name} · {part.id}. This model applies to this motor instance.</p>
      <label>Control mode
        <select className="input" value={draft.mode} onChange={(event) => edit({ mode: event.target.value as ActuatorProfile['mode'] })}>
          {Object.entries(MODE_NAME).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <div className="sim-model-pair">
        {fieldsForMode(draft.mode).map((field) => (
          <label key={field.key}>{field.label}{field.unit && ` (${field.unit})`}{('optional' in field) && ' · optional'}
            <input className="input num" type="number" min="0" max={field.key === 'delay_s' ? MAX_ACTUATOR_DELAY_S : undefined} step="any" required={!('optional' in field)} value={draft.values[field.key]}
              onChange={(event) => edit({ values: { ...draft.values, [field.key]: event.target.value } })} />
          </label>
        ))}
      </div>
      <label>Source type
        <select className="input" value={draft.source.kind} onChange={(event) => edit({ source: { ...draft.source, kind: event.target.value as ActuatorProfile['source']['kind'] } })}>
          <option value="assumed">{SOURCE_NAME.assumed}</option>
          <option value="datasheet">{SOURCE_NAME.datasheet}</option>
          {draft.source.kind === 'identified' && <option value="identified">{SOURCE_NAME.identified}</option>}
        </select>
      </label>
      <label>Source reference<input className="input" required value={draft.source.reference} onChange={(event) => edit({ source: { ...draft.source, reference: event.target.value } })} /></label>
      {draft.mode === 'position' && (
        <details className="actuator-fit">
          <summary>Fit a recorded step response</summary>
          <p>Use a JSON recording with <code>target_rad</code>, <code>effective_inertia_kg_m2</code>, <code>reference</code> and <code>samples</code> containing <code>t_s</code> and <code>position_rad</code>. The fit updates gains and delay.</p>
          <label>Step recording<input type="file" accept=".json,application/json" disabled={pending} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setFit(null); }} /></label>
          <div className="actuator-fit-actions">
            <button type="button" className="btn" disabled={pending || !file} onClick={() => void previewFit()}>Preview fit</button>
            {preview && <button type="button" className="btn" onClick={() => { setDraft(actuatorDraft(preview.profile)); setError(''); setFit(null); }}>Use fit</button>}
          </div>
          {preview && <p className="actuator-fit-result">Kp {preview.profile.kp?.toPrecision(4)} · Kd {preview.profile.kd?.toPrecision(4)} · Delay {preview.profile.delay_s.toPrecision(4)} s · RMS {preview.rms_rad.toPrecision(3)} rad</p>}
        </details>
      )}
      {(error || changed) && <p className="sim-model-error" role="alert">{changed ? 'The saved model changed. Reopen the editor to use the latest version.' : error}</p>}
    </ModelEditor>
  );
}
