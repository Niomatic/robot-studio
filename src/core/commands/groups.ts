import { GROUP_INFO, PART_GROUPS, isPartGroup, moduleGroup } from '../groups';
import type { ModuleLookup, PartGroup, Project } from '../types';

/** Commands on the standard groups: which group a part is in. */
export type GroupCommand =
  /** Put parts into one of the five groups; `group: null` gives them back the group of their module. */
  { type: 'part.group'; ids: string[]; group: PartGroup | null };

type Result = Record<string, unknown>;

export function applyGroupCommand(p: Project, cmd: GroupCommand, lookup: ModuleLookup): Result {
  if (!Array.isArray(cmd.ids) || !cmd.ids.length) throw new Error('Say which parts: ids is a list of part ids, e.g. ["P4", "P5"].');
  if (cmd.group !== null && !isPartGroup(cmd.group)) throw new Error(`group is one of ${PART_GROUPS.join(', ')} (${PART_GROUPS.map((g) => `${g}: ${GROUP_INFO[g].what.toLowerCase()}`).join('; ')}), or null for the module's own group.`);
  const parts = cmd.ids.map((id) => {
    const part = p.parts.find((x) => x.id === id);
    if (!part) throw new Error(`Part "${id}" does not exist.`);
    return part;
  });
  for (const part of parts) {
    // A part only carries a group when it differs from its module's: the module's stays the rule.
    if (cmd.group === null || cmd.group === moduleGroup(lookup(part.moduleId))) delete part.group;
    else part.group = cmd.group;
  }
  return { parts: parts.map((x) => x.id), group: cmd.group ?? 'the group of each part\'s module' };
}
