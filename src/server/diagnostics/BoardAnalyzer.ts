import type { Issue, ModuleLookup, Project } from '@core/types';
import { boardLayout, projectBoards } from '@core/boards';
import type { BoardService } from '../board/BoardService';
import type { Analyzer } from './Analyzer';

/** The most findings listed one by one; a board with more has one cause, not forty. */
const LISTED = 8;

/**
 * The board's copper against the fabrication rules, by the EDA core's design-rule check:
 * tracks too close to a pad of another net, shorts, overlaps. Connections that are still
 * open are reported by the rule checks (pcb.unrouted), not here.
 */
export class BoardAnalyzer implements Analyzer {
  readonly id = 'board';

  constructor(private board: BoardService) {}

  async analyze(project: Project, lookup: ModuleLookup): Promise<Issue[]> {
    const boards = projectBoards(project).filter((board) => boardLayout(project, board.id).traces.length);
    return (await Promise.all(boards.map(async (board): Promise<Issue[]> => {
      let findings;
      try { findings = await this.board.check(project, lookup, board.id); }
      catch (e) { return [{ severity: 'info', code: 'pcb.unchecked', boardId: board.id, message: `${board.name}: copper could not be checked: ${e instanceof Error ? e.message : String(e)}` }]; }
      const issues: Issue[] = findings.slice(0, LISTED).map((f) => ({ severity: 'error', code: `pcb.${f.kind}`, boardId: board.id, message: `${board.name}: ${f.message}${f.at ? ` — at ${f.at[0]}, ${f.at[1]} mm` : ''}.`, ...(f.at ? { board: f.at } : {}) }));
      if (findings.length > LISTED) issues.push({ severity: 'error', code: 'pcb.more', boardId: board.id, message: `${board.name}: ${findings.length - LISTED} more places break the fabrication rules.` });
      return issues;
    }))).flat();
  }
}
