import { ArrowRight, FilePlus2, FolderOpen, Hexagon, Loader2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { request, useApp } from '@/state/store';
import { enterProject } from './goHome';

/** What is being started: a new project, a file, or the sample of that id. */
type Busy = 'new' | 'open' | `sample:${string}` | null;

function Action({ icon, tone, title, text, busy, disabled, onClick }: { icon: ReactNode; tone: string; title: string; text: string; busy?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button className={`start-action ${tone}`} disabled={disabled} onClick={onClick}>
      <span className="start-ico">{busy ? <Loader2 size={19} className="spin" /> : icon}</span>
      <span className="start-text">
        <b>{title}</b>
        <span>{text}</span>
      </span>
      <ArrowRight size={15} className="start-go" />
    </button>
  );
}

/** The new project, asked for its name in place: a robot is easier to find again by its name than by "Untitled". */
function NewProjectForm({ onCreate, onCancel }: { onCreate: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  return (
    <form
      className="start-action new-form"
      onSubmit={(e) => {
        e.preventDefault();
        onCreate(name.trim());
      }}
    >
      <span className="start-ico">
        <FilePlus2 size={19} />
      </span>
      <input className="input" autoFocus value={name} placeholder="Name of the new robot" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onCancel()} />
      <button type="submit" className="btn primary">
        Create
      </button>
      <button type="button" className="btn ghost" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}

/** The ways to start: an empty robot, a project from this computer, or a sample (whatever the samples folder holds). */
export function StartActions() {
  const desktop = useApp((s) => s.info?.desktop);
  const samples = useApp((s) => s.info?.samples) ?? [];
  const [busy, setBusy] = useState<Busy>(null);
  const [naming, setNaming] = useState(false);

  const run = async (kind: Busy, job: () => Promise<boolean>) => {
    setBusy(kind);
    try {
      if (await job()) enterProject();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="start-actions">
      {naming ? (
        <NewProjectForm
          onCancel={() => setNaming(false)}
          onCreate={(name) => {
            setNaming(false);
            void run('new', async () => !!(await request('project.new', { name: name || 'Untitled robot' })));
          }}
        />
      ) : (
        <Action icon={<FilePlus2 size={19} />} tone="blue" title="New project" text="An empty robot in a project folder of its own. Add parts yourself, or ask an agent to design it." busy={busy === 'new'} disabled={!!busy} onClick={() => setNaming(true)} />
      )}
      <Action
        icon={<FolderOpen size={19} />}
        tone="amber"
        title="Open project…"
        text={desktop ? 'A project.robotstudio file or an exported archive from this computer — one made here, or one someone sent you.' : 'Opening files needs the desktop app; this window runs in a browser.'}
        busy={busy === 'open'}
        disabled={!!busy || !desktop}
        onClick={() => void run('open', async () => !!(await request<{ path?: string }>('project.open'))?.path)}
      />
      {samples.map((sample) => (
        <Action
          key={sample.id}
          icon={<Hexagon size={19} />}
          tone="violet"
          title={`Sample robot · ${sample.name}`}
          text={busy === `sample:${sample.id}` ? 'Opening a copy of the sample — it becomes a project of its own…' : sample.description}
          busy={busy === `sample:${sample.id}`}
          disabled={!!busy}
          onClick={() => void run(`sample:${sample.id}`, async () => !!(await request('project.sample', { id: sample.id })))}
        />
      ))}
    </div>
  );
}
