import { FolderTree } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MANIFEST_NAME } from '@core/package';
import { CATEGORY_LABEL, type Category } from '@core/types';
import { useAnnotatePlace } from '@/features/annotate/targets';
import { useApp } from '@/state/store';
import { FilePreview } from './FilePreview';
import { FileTree } from './FileTree';
import { fileTree, formatBytes } from './treeModel';
import { useProjectFiles } from './useProjectFiles';

export function ProjectExplorer({ active, show }: { active: boolean; show(): void }) {
  const project = useApp((s) => s.project)!;
  const listing = useProjectFiles(active);
  const [picked, setPicked] = useState(MANIFEST_NAME);
  const file = listing?.files.find((entry) => entry.path === picked) ?? listing?.files[0];

  useAnnotatePlace('project', {
    source: () => active && file && file.path !== MANIFEST_NAME ? { kind: 'file', path: file.path, label: `File ${file.path}` } : null,
    reveal: (target) => {
      if (target.kind !== 'file' || !target.path) return;
      setPicked(target.path);
      show();
    },
  });

  const root = useMemo(() => {
    if (!listing) return null;
    // The folder's name comes from its controller, app or standard part category.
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

  if (!listing || !root || !file) return <p className="project-files-wait" role="status">Reading project files…</p>;
  return (
    <>
      <aside className="project-side" aria-label="Project Explorer">
        <div className="project-where" title={listing.folder}>
          <div className="section-title project-folder-heading"><FolderTree size={13} aria-hidden="true" /> Project folder</div>
          <div className="project-folder mono">{listing.folder}</div>
          <div className="muted">{root.count} files · {formatBytes(root.bytes)} · saved automatically</div>
        </div>
        <section className="project-scroll workspace-dock-scroll" aria-label="Project files">
          <FileTree root={root} selected={file.path} onSelect={setPicked} active={active} />
        </section>
      </aside>
      <FilePreview key={file.path} file={file} listing={listing} root={root} onSelect={setPicked} />
    </>
  );
}
