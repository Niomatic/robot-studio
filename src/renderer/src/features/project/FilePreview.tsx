import { ArrowUpRight, Code2, LayoutDashboard } from 'lucide-react';
import { useState } from 'react';
import { isTextFile } from '@core/extensions';
import type { PackageListing } from '@core/package';
import { workspaceInfo } from '@/app/workspaces';
import type { Reveal } from '@/features/code/Editor';
import { useApp, useLookup } from '@/state/store';
import { explorerDestination, fileEntry, openExplorerDestination } from './explorerTargets';
import { FileIcon } from './FileIcon';
import { SourceView } from './SourceView';
import { formatBytes, type FolderNode, type PackageFile } from './treeModel';
import { overviewOf } from './views/overviewOf';
import './views/views.css';

/** File types as they are shown in the preview. */
const LABELS: Record<string, string> = {
  assembly: 'Assembly',
  mates: 'Mates and joints',
  wires: 'Wires',
  motion: 'Motion',
  nets: 'Netlist',
  schematic: 'Schematic sheet',
  pcb: 'Circuit board',
  targets: 'Build targets',
  code: 'Source file',
  controls: 'Controls',
  connections: 'Connections',
  extensions: 'Apps & tools',
  'extension-file': 'File of an app',
  ai: 'AI models',
  'model-file': 'File of an AI model',
  custom: 'Custom part',
  guide: 'Build guide',
  'guide-image': 'Guide image',
  'project-cover': 'Project image',
  library: 'Standard part',
  model: 'Imported model',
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
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const [tab, setTab] = useState<'overview' | 'source'>('overview');
  const [reveal, setReveal] = useState<Reveal | null>(null);

  const destination = explorerDestination(fileEntry(file), project);
  const overview = overviewOf(file, file.holds === 'module' && file.id ? lookup(file.id) : undefined, root);
  const manifest = file.kind === 'manifest';
  const hasSource = file.holds !== 'asset' && file.holds !== 'image' && (file.holds !== 'file' || isTextFile(file.path));
  const showSource = (line?: number) => {
    setTab('source');
    if (line) setReveal({ line, nonce: Date.now() });
  };
  const source = hasSource && (tab === 'source' || !overview);

  const open = () => {
    const state = useApp.getState();
    if (file.kind === 'motion' && file.id) state.setPlayingMotion(file.id);
    if (destination) openExplorerDestination(destination, state);
  };

  return (
    <div className="file-preview">
      <header className="file-head">
        <div className={`file-head-icon kind-${file.kind}`}>
          <FileIcon kind={file.kind} size={18} />
        </div>
        <div className="file-head-text">
          <h1 className="file-title" tabIndex={-1}>{manifest ? 'Project overview' : file.title}</h1>
          <div className="file-sub">
            {!manifest && <span className="file-kind">{Object.hasOwn(LABELS, file.kind) ? LABELS[file.kind] : 'Project data'}</span>}
            {!manifest && file.summary && <span>{file.summary}</span>}
            <span className="file-path mono" title={`${listing.folder}/${file.path}`}>
              {manifest ? file.path : `${file.path} · ${formatBytes(file.bytes)}`}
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
        {destination && (
          <button className="btn" onClick={open}>
            Open in {workspaceInfo(destination.workspace).label} <ArrowUpRight size={13} />
          </button>
        )}
      </header>
      {source ? (
        <SourceView file={file} listing={listing} place={destination?.workspace} reveal={reveal} />
      ) : (
        <div className="file-body workspace-dock-scroll">{overview ? overview({ file, listing, go: onSelect, showSource }) : <div className="pv-none">Nothing to show for this file.</div>}</div>
      )}
    </div>
  );
}
