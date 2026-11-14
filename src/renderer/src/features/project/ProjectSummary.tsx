import { useApp } from '@/state/store';
import { FileIcon } from './FileIcon';
import { formatBytes, type FolderNode, type PackageFile } from './treeModel';

const SHOWN = 5;

/** Every file in a folder and under it, in order. */
const within = (node: FolderNode): PackageFile[] => [...node.files, ...node.folders.flatMap(within)];

/** The project at a glance, as its manifest tells it: what is in each of its standard folders. */
export function ProjectSummary({ root, onSelect }: { root: FolderNode; onSelect(path: string): void }) {
  const description = useApp((s) => s.project!.description);
  return (
    <div className="project-summary">
      {description && <p className="desc">{description}</p>}
      <div className="project-tiles">
        {root.folders.map((folder) => {
          const files = within(folder);
          return (
            <section key={folder.path} className="project-tile">
              <header>
                <span className="tile-name">{folder.label}</span>
                <span className="tile-count">
                  {folder.count} {folder.count === 1 ? 'file' : 'files'} · {formatBytes(folder.bytes)}
                </span>
              </header>
              {folder.what && <p className="tile-what">{folder.what}</p>}
              {files.slice(0, SHOWN).map((file) => (
                <button key={file.path} className="tile-file" title={file.path} onClick={() => onSelect(file.path)}>
                  <FileIcon kind={file.kind} size={13} />
                  <span className="tile-title">{file.title}</span>
                  {file.summary && <span className="tile-summary">{file.summary}</span>}
                </button>
              ))}
              {files.length > SHOWN && <div className="tile-more">and {files.length - SHOWN} more</div>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
