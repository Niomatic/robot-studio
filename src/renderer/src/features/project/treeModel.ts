import { FOLDERS, folderOf, type PackageListing } from '@core/package';

export type PackageFile = PackageListing['files'][number];

export interface FolderNode {
  /** From the project folder; '' is the project folder itself. */
  path: string;
  label: string;
  /** What the standard says this folder is for. */
  what?: string;
  folders: FolderNode[];
  files: PackageFile[];
  /** The files in it and under it, and what they weigh. */
  count: number;
  bytes: number;
}

/**
 * The files of a package as its folders, in the order the manifest lists them. `name` gives a
 * folder the standard does not name — a controller's, a category's — its name; it is called by its path otherwise.
 */
export function fileTree(files: PackageFile[], name: (path: string) => string | undefined = () => undefined): FolderNode {
  const folders = new Map<string, FolderNode>();
  const folder = (path: string): FolderNode => {
    const known = folders.get(path);
    if (known) return known;
    const node: FolderNode = { path, label: FOLDERS[path]?.label ?? name(path) ?? path.slice(path.lastIndexOf('/') + 1), what: FOLDERS[path]?.what, folders: [], files: [], count: 0, bytes: 0 };
    folders.set(path, node);
    if (path) folder(folderOf(path)).folders.push(node);
    return node;
  };
  const root = folder('');
  for (const file of files) {
    folder(folderOf(file.path)).files.push(file);
    for (let path = folderOf(file.path); ; path = folderOf(path)) {
      const node = folders.get(path)!;
      node.count++;
      node.bytes += file.bytes;
      if (!path) break;
    }
  }
  return root;
}

export function findFolder(root: FolderNode, path: string): FolderNode | undefined {
  let current: FolderNode | undefined = root;
  let prefix = '';
  for (const segment of path.split('/')) {
    prefix = prefix ? `${prefix}/${segment}` : segment;
    current = current?.folders.find((folder) => folder.path === prefix);
  }
  return current;
}

export const formatBytes = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
