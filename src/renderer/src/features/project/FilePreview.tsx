import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import type { PackageListing } from '@core/package';
import { stepAssets } from '@core/solid';
import type { Workspace } from '@core/types';
import { workspaceInfo } from '@/app/workspaces';
import { useApp, useLookup } from '@/state/store';
import { BoardThumb } from './BoardThumb';
import { FileIcon } from './FileIcon';
import { formatBytes, type FolderNode, type PackageFile } from './treeModel';
import { ModuleView } from './ModuleView';
import { ProjectSummary } from './ProjectSummary';
import { useFileText } from './useProjectFiles';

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
  targets: { label: 'Build targets', place: 'code' },
  code: { label: 'Source file', place: 'code' },
  controls: { label: 'Controls', place: 'controls' },
  connections: { label: 'Connections', place: 'controls' },
  custom: { label: 'Custom part', place: 'mechanical' },
  library: { label: 'Standard part' },
  model: { label: 'Imported model' },
};

interface FilePreviewProps {
  file: PackageFile;
  listing: PackageListing;
  root: FolderNode;
  onSelect(path: string): void;
}

/** One file of the project: what it is, where it is, and what is in it — as a picture where it has one, as the file itself always. */
export function FilePreview({ file, listing, root, onSelect }: FilePreviewProps) {
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  const openCode = useApp((s) => s.openCode);
  const lookup = useLookup();
  const [raw, setRaw] = useState(false);

  const kind = KINDS[file.kind] ?? { label: 'File' };
  const def = file.holds === 'module' && file.id ? lookup(file.id) : undefined;
  const picture =
    file.kind === 'manifest' ? <ProjectSummary root={root} onSelect={onSelect} /> : def ? <ModuleView def={def} /> : file.kind === 'pcb' ? <BoardThumb /> : null;
  const showText = file.holds !== 'asset' && (raw || !picture);
  const text = useFileText(showText ? file.path : null, listing);
  const users = file.holds === 'asset' ? project.customModules.filter((m) => stepAssets(m.solid?.features ?? []).some((asset) => file.path.endsWith(`/${asset}`))) : [];

  const open = () => (file.kind === 'code' && file.controller && file.file ? openCode({ partId: file.controller, path: file.file, line: 1 }) : kind.place && setWorkspace(kind.place));

  return (
    <div className="file-preview">
      <header className="file-head">
        <div className="file-head-icon">
          <FileIcon kind={file.kind} size={18} />
        </div>
        <div className="file-head-text">
          <div className="insp-title">{file.title}</div>
          <div className="insp-sub">
            {kind.label}
            {file.summary ? ` · ${file.summary}` : ''}
          </div>
          <div className="file-path mono" title={`${listing.folder}/${file.path}`}>
            {file.path} · {formatBytes(file.bytes)}
          </div>
        </div>
        {picture && (
          <div className="seg">
            <button className={raw ? '' : 'on'} onClick={() => setRaw(false)}>
              Preview
            </button>
            <button className={raw ? 'on' : ''} onClick={() => setRaw(true)}>
              File
            </button>
          </div>
        )}
        {kind.place && (
          <button className="btn" onClick={open}>
            Open in {workspaceInfo(kind.place).label} <ArrowUpRight size={13} />
          </button>
        )}
      </header>
      <div className="file-body">
        {showText ? (
          <pre className="file-text">{text ?? 'Reading…'}</pre>
        ) : picture ? (
          picture
        ) : (
          <div className="file-note">
            <p>Geometry imported from a STEP file, kept with the project so that the parts made from it can always be rebuilt.</p>
            {users.length > 0 && <p>Used by {users.map((m) => m.name).join(', ')}.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
