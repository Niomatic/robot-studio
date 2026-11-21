import { Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { AiDestination } from '@core/ai/destinations';
import { AI_FORMAT_INFO, AI_FORMATS } from '@core/ai/models';
import type { AiFormat } from '@core/ai/types';

export const destinationKinds: Record<AiDestination['kind'], string> = {
  workstation: 'Personal computer',
  board: 'Onboard computer or board',
  api: 'Existing inference API',
  other: 'Other host',
};

function availableId(name: string, existing: readonly AiDestination[]) {
  const used = new Set(existing.map(({ id }) => id));
  const stem = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 26).replace(/-+$/, '') || 'destination';
  let id = stem;
  for (let suffix = 2; used.has(id); suffix += 1) id = `${stem}-${suffix}`;
  return id;
}

export function DestinationDialog({ existing, initial, onSave, onClose }: {
  existing: readonly AiDestination[];
  initial: AiDestination['kind'];
  onSave(destination: AiDestination): Promise<boolean>;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [kind, setKind] = useState(initial);
  const [local, setLocal] = useState(initial === 'workstation');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const isLocal = kind === 'workstation' && local;
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const read = (field: string) => String(form.get(field) ?? '').trim() || undefined;
    const name = read('name');
    if (!name) { setProblem('Enter a destination name.'); return; }
    const formats = form.getAll('formats') as AiFormat[];
    const destination: AiDestination = {
      id: availableId(name, existing),
      name,
      kind,
      access: isLocal ? 'local' : 'declared',
      runtime: isLocal ? 'ONNX Runtime' : read('runtime'),
      address: isLocal ? undefined : read('address'),
      transport: isLocal ? 'Local process' : read('transport'),
      platform: read('platform'),
      formats: isLocal ? ['onnx'] : formats.length ? formats : undefined,
    };
    setBusy(true);
    setProblem('');
    try {
      if (await onSave(destination)) onClose();
      else setProblem('The destination could not be saved. Check the project connection and try again.');
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <dialog className="dialog lc-destination-dialog" ref={dialog} aria-labelledby={title} onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <header className="dialog-head">
        <h2 id={title}>Add destination</h2>
        <button type="button" className="icon-btn sm" aria-label="Close" disabled={busy} onClick={onClose}><X size={16} /></button>
      </header>
      <form className="dialog-body lc-destination-form" onSubmit={(event) => void save(event)}>
        <p>Save the destination to this project so people and agents can select it for a model.</p>
        <fieldset disabled={busy}>
          <label>Name<input name="name" className="input" required maxLength={64} autoFocus placeholder="Workshop computer" /></label>
          <label>Kind<select name="kind" className="input" value={kind} onChange={(event) => setKind(event.target.value as AiDestination['kind'])}>
            {Object.entries(destinationKinds).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select></label>
          {kind === 'workstation' && (
            <label className="lc-destination-check">
              <input type="checkbox" name="local" checked={local} onChange={(event) => setLocal(event.target.checked)} />
              Use the local ONNX Runtime on this computer
            </label>
          )}
          {!isLocal && <>
            <label>Board, host or endpoint<input name="address" className="input" maxLength={160} placeholder="Board name, hostname or URL" /></label>
            <label>Connection<input name="transport" className="input" maxLength={64} placeholder="Wi-Fi, USB or HTTPS" /></label>
            <label>Runtime<input name="runtime" className="input" maxLength={64} placeholder="ONNX Runtime" /></label>
          </>}
          <details>
            <summary>Compatibility details</summary>
            <div className="lc-compatibility">
              <label>Platform or architecture<input name="platform" className="input" maxLength={64} placeholder="Linux ARM64" /></label>
              {!isLocal && <div className="lc-format-options" role="group" aria-label="Artifact formats">
                {AI_FORMATS.filter((format) => format !== 'other').map((format) => (
                  <label key={format}><input type="checkbox" name="formats" value={format} />{AI_FORMAT_INFO[format].label}</label>
                ))}
              </div>}
            </div>
          </details>
        </fieldset>
        {problem && <p className="ai-finding error" role="alert">{problem}</p>}
        <footer className="lc-dialog-actions">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={busy}><Plus size={15} /> {busy ? 'Saving…' : 'Add destination'}</button>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}
