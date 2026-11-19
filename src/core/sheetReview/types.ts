import type { Finding, Rule, Severity } from '../rules';
import type { SchematicFrame } from '../schematicFrame';
import type { SheetNet, Sym } from '../schematicDrawing';

/** A rectangle in sheet units, +y down. */
export interface Box { x0: number; y0: number; x1: number; y1: number }

/** A page as the review reads it (brief 193): what the window draws there, worked out once for every rule. */
export interface SheetView {
  boardId: string;
  sheetId: string;
  symbols: Sym[];
  nets: SheetNet[];
  frame: SchematicFrame | null;
}

export type IssueSeverity = Severity;

/** Something a rule found on a page: what it is, where, and what it names. */
export interface SheetIssue extends Finding {
  /** Where on the sheet, in sheet units. */
  at: [number, number];
  parts?: string[];
  nets?: string[];
}

/**
 * One check of how a page reads (brief 193). Each is a module of its own, listed in `SHEET_RULES`: a new check is one file
 * that implements this and one line in that list — what runs the rules, the MCP tools and the window read only this interface.
 */
export type SheetRule = Rule<SheetView, SheetIssue>;
