import { pcbConfiguration } from '@core/pcbConfiguration';
import type { Project } from '@core/types';

// KiCad's expression lexer unescapes only apostrophes; the outer S-expression handles slashes.
const expressionString = (value: string) => `'${value.replace(/'/g, "\\'")}'`;

/** Coupling gaps are routing targets; only a smaller explicit pair gap relaxes copper clearance. */
export function nativePairDrcRules(project: Pick<Project, 'pcb' | 'nets'>): string {
  const { rules, routing } = pcbConfiguration(project.pcb);
  return (routing?.pairs ?? []).map((pair) => {
    const positive = project.nets.find((net) => net.id === pair.positiveNetId), negative = project.nets.find((net) => net.id === pair.negativeNetId);
    if (!positive || !negative) return '';
    for (const member of [positive, negative]) {
      if (member.name.endsWith('\\')) throw new Error(`KiCad cannot express pair net ${member.id}: its name ends in a backslash. Rename that net.`);
      if (project.nets.some((net) => net.id !== member.id && net.name.toLocaleUpperCase('en-US') === member.name.toLocaleUpperCase('en-US'))) throw new Error(`KiCad compares rule net names without case sensitivity; pair net ${member.id} has an ambiguous name. Rename one of those nets.`);
    }
    const p = expressionString(positive.name), n = expressionString(negative.name);
    // Literal on the left prevents KiCad from interpreting '*' and '?' in real names as wildcards.
    const condition = `((${p} == A.NetName && ${n} == B.NetName) || (${n} == A.NetName && ${p} == B.NetName))`;
    const memberClearance = (netId: string) => { const assignment = project.pcb.netClasses?.assignments.find((item) => item.netId === netId); return project.pcb.netClasses?.classes.find((item) => item.id === assignment?.classId)?.clearance ?? rules.clearance; };
    const clearance = Math.max(memberClearance(positive.id), memberClearance(negative.id));
    const gap = Math.min(clearance, pair.gap), viaGap = Math.min(clearance, pair.viaGap);
    return `(rule ${JSON.stringify(`Differential ${pair.id} copper clearance`)} (condition ${JSON.stringify(condition)}) (constraint clearance (min ${gap}mm)))\n`
      + `(rule ${JSON.stringify(`Differential ${pair.id} via clearance`)} (condition ${JSON.stringify(`${condition} && (A.Type == 'Via' || B.Type == 'Via')`)}) (constraint clearance (min ${viaGap}mm)))\n`;
  }).join('');
}
