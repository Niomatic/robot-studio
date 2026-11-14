import { PROCESS_LABEL, type Issue, type ModuleLookup, type Project } from '../types';

/**
 * What is wrong with a made part's drawing before a kernel is asked: a part that is made
 * and says nothing about how exact it has to be. (A tolerance that no longer finds its
 * hole needs the solid: the server's diagnostics report that.)
 */
export function drawingIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const issues: Issue[] = [];
  const users = new Map<string, string[]>();
  for (const part of project.parts) users.set(part.moduleId, [...(users.get(part.moduleId) ?? []), part.id]);
  for (const [moduleId, parts] of users) {
    const def = lookup(moduleId);
    if (!def?.manufacturing || def.manufacturing.process === 'pcb' || !def.solid || def.manufacturing.tolerance) continue;
    issues.push({
      severity: 'warning',
      code: 'drawing.no_tolerance',
      message: `${def.name} is made (${PROCESS_LABEL[def.manufacturing.process]}) but has no general tolerance: its drawing cannot say how exact it has to be. Give it an ISO 2768-1 class — f, m, c or v — with set_tolerances.`,
      parts,
    });
  }
  return issues;
}
