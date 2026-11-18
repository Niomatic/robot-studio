import { boardById, boardLayout, projectForBoard } from '../boards';
import { MAX_SCOPED_RULES, normalizePcbScopedRule, type PcbScopedRule } from '../pcbScopedRules';
import type { Project } from '../types';

/**
 * Scoped design rules (brief 159): set one — added, or put in place of the one of its id, guarded by what was read — or
 * take some away. One Undo step each. The copper is not touched; KiCad's check, filler and router read the rules.
 */
export type PcbRuleCommand = (
  | { type: 'pcb.rule.set'; rule: unknown; expected?: PcbScopedRule | null }
  | { type: 'pcb.rule.remove'; ids: string[] }
) & { projectId?: string; boardId?: string };

export function applyPcbRuleCommand(project: Project, command: PcbRuleCommand): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the rule was edited. Refresh the board.');
  const boardId = boardById(project, command.boardId).id, pcb = boardLayout(project, boardId), rules = pcb.scopedRules ?? [];
  const store = (next: PcbScopedRule[]) => { if (next.length) pcb.scopedRules = next; else delete pcb.scopedRules; };
  if (command.type === 'pcb.rule.remove') {
    if (!Array.isArray(command.ids) || !command.ids.length) throw new Error('Name the scoped rules to remove by their ids.');
    const missing = command.ids.find((id) => !rules.some((rule) => rule.id === id));
    if (missing) throw new Error(`Board ${boardId} has no scoped rule ${missing}.`);
    store(rules.filter((rule) => !command.ids.includes(rule.id)));
    return { boardId, removed: command.ids };
  }
  const rule = normalizePcbScopedRule(command.rule, pcb, projectForBoard(project, boardId).nets.map((net) => net.id));
  const current = rules.find((item) => item.id === rule.id) ?? null;
  if (command.expected !== undefined && JSON.stringify(current) !== JSON.stringify(command.expected)) throw new Error(`Scoped rule ${rule.id} changed since it was read. Refresh the rules.`);
  if (!current && rules.length >= MAX_SCOPED_RULES) throw new Error(`A board holds at most ${MAX_SCOPED_RULES} scoped rules.`);
  store(current ? rules.map((item) => item.id === rule.id ? rule : item) : [...rules, rule]);
  return { boardId, rule, added: !current };
}
