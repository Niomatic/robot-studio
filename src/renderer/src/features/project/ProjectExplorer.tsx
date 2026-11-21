import { HardDrive } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { MANIFEST_NAME } from '@core/package';
import { CATEGORY_LABEL, type Category } from '@core/types';
import { useAnnotatePlace } from '@/features/annotate/targets';
import { useApp } from '@/state/store';
import { FilePreview } from './FilePreview';
import { FileTree } from './FileTree';
import { FolderPreview } from './FolderPreview';
import { fileTree, findFolder, formatBytes } from './treeModel';
import { useProjectFiles } from './useProjectFiles';

export function ProjectExplorer({ active, show }: { active: boolean; show(): void }) {
  const project = useApp((s) => s.project)!;
  const { listing, error, retry, connected } = useProjectFiles(active);
  const [picked, setPicked] = useState(MANIFEST_NAME);
  const sheet = useRef<HTMLDivElement>(null);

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

  const pickedFile = listing?.files.find((entry) => entry.path === picked);
  const folder = !pickedFile && root ? findFolder(root, picked) : undefined;
  const file = folder ? undefined : pickedFile ?? root?.files.find((entry) => entry.path === MANIFEST_NAME) ?? listing?.files[0];
  const selected = folder?.path ?? file?.path ?? '';

  useAnnotatePlace('project', {
    source: () => active && file && file.path !== MANIFEST_NAME ? { kind: 'file', path: file.path, label: `File ${file.path}` } : null,
    reveal: (target) => {
      if (target.kind !== 'file' || !target.path) return;
      setPicked(target.path);
      show();
    },
  });

  const go = (path: string) => {
    setPicked(path);
    requestAnimationFrame(() => sheet.current?.querySelector<HTMLElement>('.file-title')?.focus());
  };

  return (
    <>
      <aside className="project-side" aria-label="Project Explorer">
        <section className="project-scroll workspace-dock-scroll" aria-label="Project files">
          <h2 className="project-side-label">Project files</h2>
          {root && <FileTree root={root} selected={selected} selectedFolder={folder?.path} onSelect={setPicked} active={active} />}
        </section>
        {listing && root && <footer className="project-where" title={listing.folder}>
          <HardDrive size={16} aria-hidden="true" />
          <span><strong>Project package</strong><small>{root.count} {root.count === 1 ? 'file' : 'files'} · {formatBytes(root.bytes)}</small></span>
        </footer>}
      </aside>
      <div className="project-sheet" ref={sheet}>
        {error ? (
          <div className="project-files-wait">
            <p role="alert">Could not read project files. {error}</p>
            <button type="button" className="btn" onClick={retry} disabled={!connected}>Retry</button>
          </div>
        ) : !listing || !root ? <p className="project-files-wait" role="status">Reading project files…</p>
          : folder ? <FolderPreview key={folder.path} folder={folder} onSelect={go} />
          : file ? <FilePreview key={file.path} file={file} listing={listing} root={root} onSelect={go} />
          : <p className="project-files-wait" role="status">This project has no files to show.</p>}
      </div>
    </>
  );
}
