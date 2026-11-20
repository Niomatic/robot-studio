import { ArrowUpRight, Code2, LayoutDashboard } from 'lucide-react';
import { useState } from 'react';
import { isTextFile } from '@core/extensions';
import type { PackageListing } from '@core/package';
import type { Workspace } from '@core/types';
import { workspaceInfo } from '@/app/workspaces';
import type { Reveal } from '@/features/code/Editor';
import { useApp, useLookup } from '@/state/store';
import { FileIcon } from './FileIcon';
import { SourceView } from './SourceView';
import { formatBytes, type FolderNode, type PackageFile } from './treeModel';
import { overviewOf } from './views/overviewOf';
import './views/views.css';

/** What a kind of file is called, and the place where what it holds is worked on. */
const KINDS: Record<string, { label: string; place?: Workspace }> = {
  manifest: { label: 'Project manifest' },
  assembly: { label: 'Assembly', place: 'assembly' },
  mates: { label: 'Mates and joints', place: 'assembly' },
  wires: { label: 'Wires', place: 'assembly' },
  motion: { label: 'Motion', place: 'motion' },
  nets: { label: 'Netlist', place: 'schematic' },
  schematic: { label: 'Schematic sheet', place: 'schematic' },
  pcb: { label: 'Circuit board', place: 'pcb' },
  targets: { label: 'Build targets', place: 'build' },
  code: { label: 'Source file', place: 'code' },
  controls: { label: 'Controls', place: 'controls' },
  connections: { label: 'Connections', place: 'controls' },
  extensions: { label: 'Apps & tools', place: 'build' },
  'extension-file': { label: 'File of an app', place: 'build' },
  ai: { label: 'AI models', place: 'ai' },
  'model-file': { label: 'File of an AI model', place: 'ai' },
  custom: { label: 'Custom part', place: 'mechanical' },
  library: { label: 'Standard part' },
  model: { label: 'Imported model' },
  data: { label: 'Project data', place: 'schematic' },
};

interface FilePreviewProps {
  file: PackageFile;
  listing: PackageListing;
  root: FolderNode;
  onSelect(path: string): void;
}

/**
 * One file of the project (brief 109): first what it means — the view of its kind — and,
 * on request, the file itself in VS Code's editor. Each file leads to the place that works on it.
 */
export function FilePreview({ file, listing, root, onSelect }: FilePreviewProps) {
  const setWorkspace = useApp((s) => s.setWorkspace);
  const openCode = useApp((s) => s.openCode);
  const setPlayingMotion = useApp((s) => s.setPlayingMotion);
  const lookup = useLookup();
  const [tab, setTab] = useState<'overview' | 'source'>('overview');
  const [reveal, setReveal] = useState<Reveal | null>(null);

  // Plain data is the electrical side's own, so far: anything else of that kind leads nowhere.
  const kind = (file.kind !== 'data' || file.path.startsWith('electrical/') ? KINDS[file.kind] : undefined) ?? { label: 'Project data' };
  const overview = overviewOf(file, file.holds === 'module' && file.id ? lookup(file.id) : undefined, root);
  // An imported model has no text; a file of an app has when it is one a person can read.
  const hasSource = file.holds !== 'asset' && (file.holds !== 'file' || isTextFile(file.path));
  const showSource = (line?: number) => {
    setTab('source');
    if (line) setReveal({ line, nonce: Date.now() });
  };
  const source = hasSource && (tab === 'source' || !overview);

  const open = () => {
    if (file.kind === 'code' && file.controller && file.file) return openCode({ partId: file.controller, path: file.file, line: 1 });
    if (file.kind === 'motion' && file.id) setPlayingMotion(file.id);
    if (kind.place) setWorkspace(kind.place);
  };

  return (
    <div className="file-preview">
      <header className="file-head">
        <div className={`file-head-icon kind-${file.kind}`}>
          <FileIcon kind={file.kind} size={18} />
        </div>
        <div className="file-head-text">
          <div className="file-title">{file.title}</div>
          <div className="file-sub">
            <span className="file-kind">{kind.label}</span>
            {file.summary && <span>{file.summary}</span>}
            <span className="file-path mono" title={`${listing.folder}/${file.path}`}>
              {file.path} · {formatBytes(file.bytes)}
            </span>
          </div>
        </div>
        {overview && hasSource && (
          <div className="seg" role="tablist">
            <button role="tab" aria-selected={!source} className={source ? '' : 'on'} title="What this file means" onClick={() => setTab('overview')}>
              <LayoutDashboard size={13} /> Overview
            </button>
            <button role="tab" aria-selected={source} className={source ? 'on' : ''} title={file.kind === 'code' ? 'The code, in the editor of VS Code — it can be edited here' : 'The file itself, as it is saved'} onClick={() => showSource()}>
              <Code2 size={13} /> {file.kind === 'code' ? 'Code' : 'Source'}
            </button>
          </div>
        )}
        {kind.place && (
          <button className="btn" onClick={open}>
            Open in {workspaceInfo(kind.place).label} <ArrowUpRight size={13} />
          </button>
        )}
      </header>
      {source ? (
        <SourceView file={file} listing={listing} place={kind.place} reveal={reveal} />
      ) : (
        <div className="file-body">{overview ? overview({ file, listing, go: onSelect, showSource }) : <div className="pv-none">Nothing to show for this file.</div>}</div>
      )}
    </div>
  );
}
