import type { Issue } from './types';

/**
 * Diagnostics: the list of things that are wrong with the design, kept current by the
 * server after every change, and the log of how each change moved that list. This is
 * what tells an agent "what you just did collides here".
 */

/** What an issue is about — stable while its wording and numbers change from one revision to the next. */
export const issueKey = (issue: Issue): string => `${issue.code}|${[...(issue.parts ?? [])].sort().join(',')}|${issue.net ?? issue.joint ?? ''}${issue.boardId ? `|${issue.boardId}` : ''}`;

export interface IssueChange {
  appeared: Issue[];
  resolved: Issue[];
}

export function diffIssues(before: Issue[], after: Issue[]): IssueChange {
  const was = new Set(before.map(issueKey));
  const is = new Set(after.map(issueKey));
  return { appeared: after.filter((i) => !was.has(issueKey(i))), resolved: before.filter((i) => !is.has(issueKey(i))) };
}

const ORDER = { error: 0, warning: 1, info: 2 } as const;

export const sortIssues = (issues: Issue[]): Issue[] => [...issues].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);

export const countIssues = (issues: Issue[]) => ({
  errors: issues.filter((i) => i.severity === 'error').length,
  warnings: issues.filter((i) => i.severity === 'warning').length,
  info: issues.filter((i) => i.severity === 'info').length,
});

/** One line of the diagnostics log: what a change to the project did to the list of issues. */
export interface DiagnosticEvent extends IssueChange {
  id: number;
  time: string;
  /** Project revision the change produced. */
  rev: number;
  /** Who made the change: "mcp" (an agent), "ui" (the person), "load" … */
  origin: string;
}

export interface DiagnosticsState {
  /** Project revision the issues belong to. */
  rev: number;
  /** True while a newer revision is still being analysed (the issues shown are the previous ones). */
  pending: boolean;
  /** True while the joints are still being tested across their travel (joint issues shown may be older). */
  motionPending: boolean;
  issues: Issue[];
  /** Oldest first. */
  log: DiagnosticEvent[];
}
