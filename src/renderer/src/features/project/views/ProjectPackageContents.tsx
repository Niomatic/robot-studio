import { ChevronRight, PackageOpen } from 'lucide-react';
import { FileIcon } from '../FileIcon';
import { FolderIcon } from '../FolderIcon';
import type { FolderNode, PackageFile } from '../treeModel';
import { plural } from './blocks';

const SAMPLE_COUNT = 2;

/** Show a couple of entries, with the whole folder available through the header. */
export function ProjectPackageContents({ root, files, go }: { root: FolderNode; files: PackageFile[]; go(path: string): void }) {
  return (
    <section className="project-overview-package">
      <header><h3><PackageOpen size={16} aria-hidden="true" /> Package contents</h3><span>{plural(root.count, 'file')}</span></header>
      <div className="project-overview-folders">
        {root.folders.map((folder) => {
          const samples = files.filter((entry) => entry.path.startsWith(`${folder.path}/`) && entry.kind !== 'picture').slice(0, SAMPLE_COUNT);
          return (
            <div key={folder.path} className="project-overview-folder">
              <button className="project-overview-folder-heading" type="button" title={folder.what} onClick={() => go(folder.path)}>
                <FolderIcon path={folder.path} size={17} />
                <span>{folder.label}</span>
                <small>{plural(folder.count, 'file')}</small>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
              {samples.map((file) => (
                <button className="project-overview-folder-file" key={file.path} type="button" title={file.path} onClick={() => go(file.path)}>
                  <FileIcon kind={file.kind} size={14} />
                  <span>{file.title}</span>
                  {file.summary && <small>{file.summary}</small>}
                  <ChevronRight size={13} aria-hidden="true" />
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
