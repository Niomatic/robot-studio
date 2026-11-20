import { ArrowLeft, Download, Lock, Search } from 'lucide-react';
import { useState } from 'react';
import { AI_TASK_INFO, MAX_AI_BYTES, bytesText, formatOfFile } from '@core/ai/models';
import type { AiTask } from '@core/ai/types';
import { request, useApp } from '@/state/store';
import { TaskTile } from '../TaskIcon';

interface Hit {
  repo: string;
  pipeline?: string;
  task: AiTask;
  downloads?: number;
  gated: boolean;
}
interface Repo extends Hit {
  revision: string;
  license?: string;
  files: { path: string; bytes: number }[];
  suggested: string[];
  url: string;
}

/** What the hub says a model is for, as the person chooses it; '' is any. */
const KINDS: [string, string][] = [
  ['', 'Any kind'],
  ['robotics', 'Robotics'],
  ['reinforcement-learning', 'Reinforcement learning'],
  ['object-detection', 'Object detection'],
  ['image-segmentation', 'Segmentation'],
  ['depth-estimation', 'Depth'],
  ['image-classification', 'Image classification'],
  ['image-text-to-text', 'Vision and language'],
  ['automatic-speech-recognition', 'Speech to text'],
];

const count = (n: number): string => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} k` : String(n));

/**
 * A model from Hugging Face: searched for, its files shown with their sizes, the wanted ones downloaded into the
 * project. The person's click is their yes to the download; nothing is fetched before it.
 */
export function HubPicker({ onDone }: { onDone(id: string): void }) {
  const toast = useApp((s) => s.toast);
  const job = useApp((s) => s.jobs.find((j) => j.key.startsWith('ai.download:')));
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [repo, setRepo] = useState<Repo | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());

  const open = async (name: string) => {
    setBusy(true);
    const info = await request<Repo>('ai.hub.repo', { repo: name });
    setBusy(false);
    if (!info) return;
    setRepo(info);
    setChosen(new Set(info.suggested));
  };
  const search = async () => {
    const words = query.trim();
    if (!words && !kind) return;
    // A repository typed whole ("publisher/name", or its address) is opened, not searched for.
    if (/^(https:\/\/huggingface\.co\/)?[\w.-]+\/[\w.-]+\/?$/.test(words)) return open(words);
    setBusy(true);
    const found = await request<{ models: Hit[] }>('ai.hub.search', { query: words, pipeline: kind });
    setBusy(false);
    if (found) setHits(found.models);
  };
  const download = async () => {
    if (!repo) return;
    setBusy(true);
    const out = await request<{ id: string; name?: string }>('ai.hub.download', { repo: repo.repo, files: [...chosen] });
    setBusy(false);
    if (!out) return;
    toast('info', `${out.name ?? out.id} is in the project.`);
    onDone(out.id);
  };

  if (repo) {
    const total = repo.files.filter((f) => chosen.has(f.path)).reduce((sum, f) => sum + f.bytes, 0);
    const toggle = (path: string) => setChosen((now) => { const next = new Set(now); if (!next.delete(path)) next.add(path); return next; });
    return (
      <div className="ai-hub">
        <button className="btn sm ghost ai-back" disabled={busy} onClick={() => setRepo(null)}>
          <ArrowLeft size={13} /> Back to the search
        </button>
        <div className="ai-hub-repo">
          <TaskTile task={repo.task} large />
          <div>
            <b>{repo.repo}</b>
            <small>
              {repo.pipeline ?? AI_TASK_INFO[repo.task].label} · {repo.license ? `licence ${repo.license}` : 'no licence stated'} ·{' '}
              <a href={repo.url} target="_blank" rel="noreferrer">
                its page
              </a>
            </small>
          </div>
        </div>
        {repo.gated && (
          <p className="ai-finding warning">
            <Lock size={14} /> Its publisher asks for an account's agreement before giving its files. Robot Studio signs in to no account: download it on its page, then bring the files in from this computer.
          </p>
        )}
        <div className="ai-hub-files">
          {repo.files.map((file) => (
            <label key={file.path} className={chosen.has(file.path) ? 'on' : ''}>
              <input type="checkbox" checked={chosen.has(file.path)} disabled={busy} onChange={() => toggle(file.path)} />
              <b>{file.path}</b>
              {formatOfFile(file.path) && <span className="ai-tag">model</span>}
              <small>{bytesText(file.bytes)}</small>
            </label>
          ))}
        </div>
        <footer className="ai-hub-foot">
          {busy && job ? (
            <div className="ai-progress" role="status">
              <div><i style={{ width: `${Math.round((job.progress ?? 0) * 100)}%` }} /></div>
              <small>{job.detail ?? 'Downloading…'}</small>
            </div>
          ) : (
            <small className={total > MAX_AI_BYTES ? 'over' : ''}>
              {chosen.size} file{chosen.size === 1 ? '' : 's'} · {bytesText(total)}
              {total > MAX_AI_BYTES ? ` — more than the ${bytesText(MAX_AI_BYTES)} a project's models may be together: take a smaller variant` : ' from huggingface.co, each checked against its checksum'}
            </small>
          )}
          <button className="btn primary" disabled={busy || repo.gated || !chosen.size || total > MAX_AI_BYTES} onClick={() => void download()}>
            <Download size={14} /> {busy ? 'Downloading…' : 'Download into the project'}
          </button>
        </footer>
      </div>
    );
  }

  return (
    <div className="ai-hub">
      <div className="ai-hub-search">
        <span className="search">
          <Search size={14} />
          <input autoFocus value={query} placeholder="A name, a task or publisher/name" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void search()} />
        </span>
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind of model">
          {KINDS.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <button className="btn primary" disabled={busy || (!query.trim() && !kind)} onClick={() => void search()}>
          {busy ? 'Searching…' : 'Search'}
        </button>
      </div>
      {hits === null ? (
        <p className="ai-quiet ai-hub-hint">Searches the public models of Hugging Face, the most downloaded first. Nothing is downloaded until you choose its files and press Download.</p>
      ) : hits.length === 0 ? (
        <p className="ai-quiet ai-hub-hint">Nothing found. Try fewer words, or type the model as publisher/name.</p>
      ) : (
        <div className="ai-hub-hits">
          {hits.map((hit) => (
            <button key={hit.repo} className="ai-row" disabled={busy} onClick={() => void open(hit.repo)}>
              <TaskTile task={hit.task} />
              <span className="ai-row-text">
                <b>{hit.repo}</b>
                <small>
                  {hit.pipeline ?? 'kind not stated'}
                  {hit.downloads !== undefined ? ` · ${count(hit.downloads)} downloads` : ''}
                </small>
              </span>
              {hit.gated && <Lock size={13} className="ai-lock" aria-label="Gated" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
