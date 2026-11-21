export interface VersionTarget {
  projectId: string;
  revision: number;
}

export interface VersionCommit {
  id: string;
  summary: string;
  author: string;
  date: string;
}

export interface VersionRemote {
  url: string;
  branch: string;
}

export type GitDialogKind = 'connect' | 'publish';

export interface VersionRemoteTest {
  remote: VersionRemote;
  branchExists: boolean;
  defaultBranch?: string;
  empty: boolean;
  pushChecked?: true;
}

export interface VersionStatus extends VersionTarget {
  state: 'unavailable' | 'disabled' | 'ready';
  branch?: string;
  head?: string;
  branches?: { name: string; head: string }[];
  history: VersionCommit[];
  remote?: VersionRemote;
  incoming?: string;
  ahead?: number;
  behind?: number;
  diverged?: boolean;
}

export interface VersionChange {
  path: string;
  status: 'added' | 'modified' | 'deleted';
  binary: boolean;
}

export interface VersionDiff extends VersionChange {
  patch?: string;
  truncated?: boolean;
}

export type VersionWrite = <T>(
  method: string, args?: Record<string, unknown>, success?: string, onError?: (message: string) => void,
) => Promise<{ result: T } | null>;

export const CHANGE_LABEL = { added: 'Added', modified: 'Modified', deleted: 'Deleted' } as const;

export function patchLines(patch: string) {
  let inHunk = false;
  return patch.split('\n').map((text) => {
    if (text.startsWith('diff --git ')) inHunk = false;
    if (text.startsWith('@@')) {
      inHunk = true;
      return { text, kind: 'hunk' };
    }
    if (!inHunk) return { text, kind: 'meta' };
    if (text.startsWith('+')) return { text, kind: 'added' };
    if (text.startsWith('-')) return { text, kind: 'deleted' };
    return { text, kind: 'context' };
  });
}
