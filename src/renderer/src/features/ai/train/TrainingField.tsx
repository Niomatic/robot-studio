import { FolderOpen } from 'lucide-react';
import type { TrainerField } from '@core/ai/training';
import { request, useApp } from '@/state/store';

export function TrainingField({ field, value, onChange, tasks = [] }: { field: TrainerField; value: string; onChange(value: string): void; tasks?: { id: string; name: string }[] }) {
  const desktop = useApp((s) => !!s.info?.desktop);
  const label = field.label + (field.unit ? ' (' + field.unit + ')' : '');
  const choose = async () => {
    const out = await request<{ folder?: string }>('settings.chooseFolder', { title: field.label });
    if (out?.folder) onChange(out.folder);
  };
  return (
    <label className="tr-field">
      <span>{label}{field.required && <i aria-hidden="true"> *</i>}</span>
      {field.kind === 'task' || field.kind === 'choice' ? (
        <select className="input" aria-label={label} required={field.required} value={value} onChange={(e) => onChange(e.target.value)}>
          {field.kind === 'task' ? (
            <><option value="">Choose a task</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.name}</option>)}</>
          ) : (
            <>{!field.required && field.default === undefined && <option value="">—</option>}{field.choices?.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</>
          )}
        </select>
      ) : (
        <div className="tr-input">
          <input
            className="input"
            value={value}
            aria-label={label}
            required={field.required}
            inputMode={field.kind === 'number' ? 'decimal' : undefined}
            placeholder={field.kind === 'folder' ? 'Full path to the training folder' : undefined}
            dir="auto"
            onChange={(e) => onChange(e.target.value)}
          />
          {field.kind === 'folder' && desktop && <button type="button" className="btn" onClick={() => void choose()}><FolderOpen size={14} /> Choose…</button>}
        </div>
      )}
      {field.hint && <small>{field.hint}</small>}
    </label>
  );
}
