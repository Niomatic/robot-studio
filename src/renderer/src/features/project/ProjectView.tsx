import { FolderOpen, FolderSearch, PackageOpen } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MANIFEST_NAME } from '@core/package';
import { CATEGORY_LABEL, type Category } from '@core/types';
import { request, useApp } from '@/state/store';
import { FilePreview } from './FilePreview';
import { FileTree } from './FileTree';
import { fileTree, formatBytes } from './treeModel';
import { useProjectFiles } from './useProjectFiles';
import { useAnnotatePlace } from '@/features/annotate/targets';
import './project.css';

/**
 * The Project place: the project as it is kept — a folder in the standard layout
 * (docs/project-format.md). On the left every file of it, as the manifest lists them; on the
 * right the one that is picked. Nothing is edited here: each file leads to the place that works on it.
 */
export function ProjectView() {
  const project = useApp((s) => s.project)!;
  const desktop = useApp((s) => s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const listing = useProjectFiles();
  const [picked, setPicked] = useState(MANIFEST_NAME);
  // A note written here is about the file that is picked, and one shown again picks it (brief 204).
  useAnnotatePlace('project', {
    source: () => (listing && picked !== MANIFEST_NAME ? { kind: 'file', path: picked, label: `File ${picked}` } : null),
    reveal: (target) => { if (target.kind === 'file' && target.path) setPicked(target.path); },
  });

  const root = useMemo(() => {
    if (!listing) return null;
    // A controller's folder is called by the part, an app's by its title, a library folder by its category.
    const name = (path: string) => {
      const [top, id, more] = path.split('/');
      if (more !== undefined || id === undefined) return undefined;
      if (top === 'library') return CATEGORY_LABEL[id as Category];
      if (top === 'extensions') return project.extensions?.find((e) => e.id === id)?.title;
      const part = top === 'code' ? project.parts.find((p) => p.id === id || `_${p.id}` === id) : undefined;
      return part ? `${part.id} · ${part.name}` : undefined;
    };
    return fileTree(listing.files, name);
  }, [listing, project.parts, project.extensions]);

  if (!listing || !root) return <div className="project-place" />;
  const file = listing.files.find((f) => f.path === picked) ?? listing.files[0];

  const exportProject = async () => {
    const out = await request<{ path?: string; bytes?: number }>('project.export');
    if (out?.path) toast('info', `Exported to ${out.path} (${formatBytes(out.bytes ?? 0)})`);
  };

  return (
    <div className="project-place">
      <aside className="project-side">
        <div className="project-where" title={listing.folder}>
          <div className="section-title">Project folder</div>
          <div className="project-folder mono">{listing.folder}</div>
          <div className="muted">
            {root.count} files · {formatBytes(root.bytes)} · saved automatically
          </div>
        </div>
        <div className="project-scroll">
          <FileTree root={root} selected={file.path} onSelect={setPicked} />
        </div>
        <div className="mech-actions">
          <button className="btn" disabled={!desktop} title="Open a project: a project folder's project.rsproj, or an exported .robotstudio file" onClick={() => void request('project.open')}>
            <FolderOpen size={14} /> Open…
          </button>
          <button className="btn" disabled={!desktop} title="The whole project as one .robotstudio file, to send or keep" onClick={() => void exportProject()}>
            <PackageOpen size={14} /> Export…
          </button>
          <button className="btn ghost" disabled={!desktop} title="Show the project folder" onClick={() => void request('project.reveal')}>
            <FolderSearch size={14} />
          </button>
        </div>
      </aside>
      <FilePreview key={file.path} file={file} listing={listing} root={root} onSelect={setPicked} />
    </div>
  );
}
