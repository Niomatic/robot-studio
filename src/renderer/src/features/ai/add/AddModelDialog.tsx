import { Cloud, File, FolderOpen, HardDrive, X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AI_FORMATS, AI_FORMAT_INFO, AI_TASKS, AI_TASK_INFO } from '@core/ai/models';
import type { AiTask } from '@core/ai/types';
import { Tabs, type TabInfo } from '@/ui/Tabs';
import type { Models } from '../useModels';
import { HubPicker } from './HubPicker';

type Way = 'computer' | 'hub';
const WAYS: TabInfo<Way>[] = [
  { id: 'computer', label: 'From this computer', icon: <HardDrive size={14} />, title: 'A model you trained or downloaded: its file, or the folder it is in' },
  { id: 'hub', label: 'From Hugging Face', icon: <Cloud size={14} />, title: 'A public model of the Hugging Face hub' },
];

/** The file formats a model's own file can have, in a line. */
const FORMATS = AI_FORMATS.filter((f) => f !== 'other').map((f) => AI_FORMAT_INFO[f].label).join(', ');

/** Bringing a model in from this computer: its file or its folder, and what it is. */
function FromComputer({ tools, onDone }: { tools: Models; onDone(id: string): void }) {
  const [path, setPath] = useState('');
  const [name, setName] = useState('');
  const [task, setTask] = useState<AiTask>('policy');
  const [busy, setBusy] = useState(false);
  const add = async (how: { path?: string; folder?: boolean }) => {
    setBusy(true);
    const id = await tools.add({ ...how, task, ...(name.trim() ? { name: name.trim() } : {}) });
    setBusy(false);
    if (id) onDone(id);
  };
  const folder = /[\\/]$/.test(path.trim());
  return (
    <div className="ai-add">
      <p className="ai-quiet">
        Its file is copied into the project, so the model travels with the robot. Robot Studio reads what the file says of itself — what it is fed, what it gives, how large it is. Formats: {FORMATS}.
      </p>
      <div className="ai-add-fields">
        <label>
          <span>What it is for</span>
          <select className="input" value={task} onChange={(e) => setTask(e.target.value as AiTask)}>
            {AI_TASKS.map((t) => (
              <option key={t} value={t}>
                {AI_TASK_INFO[t].label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Name</span>
          <input className="input" value={name} placeholder="Taken from the file when left empty" dir="auto" onChange={(e) => setName(e.target.value)} />
        </label>
      </div>
      <p className="ai-quiet ai-add-what">{AI_TASK_INFO[task].what}.</p>
      {tools.desktop && (
        <div className="ai-add-choose">
          <button className="btn primary" disabled={busy} onClick={() => void add({})}>
            <File size={14} /> Choose its file…
          </button>
          <button className="btn" disabled={busy} title="Every file in the folder: the model, its configuration, its tokenizer" onClick={() => void add({ folder: true })}>
            <FolderOpen size={14} /> Choose its folder…
          </button>
        </div>
      )}
      <div className="ai-path">
        <input className="input" value={path} placeholder={tools.desktop ? 'Or paste the full path of its file or folder' : 'The full path of its file, or of its folder ending in /'} onChange={(e) => setPath(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && path.trim() && void add({ path: path.trim(), folder })} />
        <button className={`btn${tools.desktop ? '' : ' primary'}`} disabled={busy || !path.trim()} onClick={() => void add({ path: path.trim(), folder })}>
          {busy ? 'Bringing it in…' : 'Bring it in'}
        </button>
      </div>
    </div>
  );
}

/** "Add a model": the two ways a model comes into the project. Training one here is not built yet, and so is not offered. */
export function AddModelDialog({ tools, start, onClose, onDone }: { tools: Models; start: Way; onClose(): void; onDone(id: string): void }) {
  const [way, setWay] = useState<Way>(start);
  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div className="dialog ai-dialog" role="dialog" aria-label="Add a model" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="dialog-head">
          <h2>Add a model</h2>
          <button className="icon-btn sm" style={{ marginLeft: 'auto' }} aria-label="Close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <Tabs<Way> tabs={WAYS} tab={way} onPick={setWay} label="Where the model comes from" className="ai-ways" />
        <div className="dialog-body ai-dialog-body">{way === 'computer' ? <FromComputer tools={tools} onDone={onDone} /> : <HubPicker onDone={onDone} />}</div>
      </div>
    </div>,
    document.body,
  );
}
