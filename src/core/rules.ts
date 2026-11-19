/**
 * The one pattern of every extra check (brief 196): a list of small rules behind one interface, each a module of its own. What runs
 * them, the MCP tools and the window read only this; a new rule is a file and a line in its list.
 */

export type Severity = 'error' | 'warning' | 'info';

/** What a rule found: which rule, how bad, and a sentence a person and an agent read. Each kind of check adds what it names. */
export interface Finding {
  rule: string;
  severity: Severity;
  message: string;
}

/** One check over a view of the design that the list's runner makes once for all of them. */
export interface Rule<View, F extends Finding> {
  /** Stable: agents and tests refer to it. */
  id: string;
  /** What it is called where people read it: a few words. */
  title: string;
  /** What it looks for, in a line: what agents are told. */
  what: string;
  check(view: View): F[];
}

const RANK: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

/**
 * Runs the rules over one view: their findings, errors first, and how many of each severity. A rule that fails is reported as a
 * note of its own (`failed` says it in that list's form) and never stops the others.
 */
export function runRules<View, F extends Finding>(rules: readonly Rule<View, F>[], view: View, failed: (rule: Rule<View, F>, message: string) => F): { findings: F[]; counts: Record<Severity, number> } {
  const findings = rules.flatMap((rule) => {
    try { return rule.check(view); } catch (error) { return [failed(rule, `This check could not run: ${(error as Error).message}`)]; }
  }).sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  const counts: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
  for (const finding of findings) counts[finding.severity]++;
  return { findings, counts };
}
