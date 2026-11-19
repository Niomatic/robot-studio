import { runLength } from './geometry';
import { labelOverlap } from './rules/labelOverlap';
import { outsideFrame } from './rules/outsideFrame';
import { pinTouch } from './rules/pinTouch';
import { symbolCrowd } from './rules/symbolCrowd';
import { symbolOverlap } from './rules/symbolOverlap';
import { wireBends } from './rules/wireBends';
import { wireCrossings } from './rules/wireCrossings';
import { wireDetour } from './rules/wireDetour';
import { wireThroughSymbol } from './rules/wireThroughSymbol';
import { runRules } from '../rules';
import type { IssueSeverity, SheetIssue, SheetRule, SheetView } from './types';

export type { IssueSeverity, SheetIssue, SheetRule, SheetView } from './types';
export { sheetView } from './view';

/**
 * Every check of how a page reads (brief 193), in the order their findings are listed. A new check is a module in `rules/` that
 * implements `SheetRule`, and one line here: nothing else changes — the review, the MCP tools and the window read the interface.
 */
export const SHEET_RULES: readonly SheetRule[] = [pinTouch, symbolOverlap, symbolCrowd, labelOverlap, wireThroughSymbol, wireDetour, wireBends, wireCrossings, outsideFrame];

/** What a page is, in numbers: what an agent compares when it tries one arrangement against another. Lower is easier to read. */
export interface SheetNumbers {
  symbols: number;
  /** Nets drawn as wires on this page, and as labels. */
  wired: number;
  labelled: number;
  crossings: number;
  bends: number;
  /** All runs, pin to pin, in sheet units. */
  wireLength: number;
}

export interface SheetReview {
  /** Errors first, then warnings, then notes. */
  issues: SheetIssue[];
  counts: Record<IssueSeverity, number>;
  numbers: SheetNumbers;
}

export function sheetNumbers(view: SheetView): SheetNumbers {
  const links = view.nets.flatMap((net) => net.links);
  return {
    symbols: view.symbols.length,
    wired: view.nets.filter((net) => !net.labelled && net.links.length).length,
    labelled: view.nets.filter((net) => net.labelled).length,
    // Every crossing is one hop, on the horizontal wire.
    crossings: view.nets.reduce((sum, net) => sum + net.hops.length, 0),
    bends: links.reduce((sum, link) => sum + Math.max(0, link.points.length - 2), 0),
    wireLength: Math.round(links.reduce((sum, link) => sum + runLength(link), 0)),
  };
}

/** Runs the rules over a page; a rule that fails is reported as what it is, and never stops the others. */
export function reviewSheet(view: SheetView, rules: readonly SheetRule[] = SHEET_RULES): SheetReview {
  const { findings, counts } = runRules(rules, view, (rule, message): SheetIssue => ({ rule: rule.id, severity: 'info', message, at: [0, 0] }));
  return { issues: findings, counts, numbers: sheetNumbers(view) };
}
