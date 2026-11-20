import { z } from 'zod';
import { searchCode, MAX_SEARCH_HITS, type SourceFile } from '@core/codeSearch';
import type { Command } from '@core/commands';
import { generatedFiles } from '@core/codegen';
import type { McpContext, ToolRegistrar } from '../mcp';
import { applyRename } from '../language/applyRename';
import type { LanguageService } from '../language/LanguageService';
import { settleWithin } from './settle';

const file = {
  partId: z.string().min(1), path: z.string().min(1),
  text: z.string().max(1_048_576).optional().describe('Optional unsaved editor text of this file; never changes the project'),
};
const input = { ...file, line: z.number().int().positive(), column: z.number().int().positive() };
const CLANGD = 'Asks clangd in that controller\'s isolated source/compilation workspace; line and column are one-based UTF-16 positions. A mode of generic means board headers/flags were unavailable; read warning. Returns source revision and stale state.';

/** Every source file of the project, and the files each controller has generated from the design. */
function sources(ctx: McpContext, partId?: string): SourceFile[] {
  const { project, lookup } = ctx.store;
  const controllers = project.parts.filter((p) => lookup(p.moduleId)?.programmable && (!partId || p.id === partId));
  if (partId && !controllers.length) throw new Error(`"${partId}" is not a programmable controller of this project.`);
  return controllers.flatMap((part) => [
    ...project.firmware.filter((f) => f.partId === part.id),
    ...generatedFiles(project, lookup, part.id).map((g) => ({ partId: part.id, path: g.path, content: g.content })),
  ]);
}

export function registerLanguageTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  tool('search_code', {
    description: `Find in Files: search the source files of one controller (partId) or of all controllers, including each controller's generated files (pin map, robot model, motions). Plain text unless regex is true; ignores case unless matchCase. Returns path, partId, one-based line and column, the match length and the line's text; at most ${MAX_SEARCH_HITS} hits (truncated says when there were more). Needs no language server and changes nothing.`,
    input: {
      partId: z.string().min(1).optional().describe('One controller; omit for every controller'),
      query: z.string().min(1).max(500), matchCase: z.boolean().optional(), wholeWord: z.boolean().optional(),
      regex: z.boolean().optional().describe('Treat query as a JavaScript regular expression'),
      limit: z.number().int().positive().max(MAX_SEARCH_HITS).optional(),
    },
  }, (a) => searchCode(sources(ctx, a.partId), a));

  const language = ctx.language;
  if (!language) return;
  registerClangdTools(tool, ctx, language, run);
}

function registerClangdTools(tool: ToolRegistrar, ctx: McpContext, language: LanguageService, run: (cmd: Command) => Record<string, unknown>): void {
  tool('get_code_intelligence_status', { description: 'Report clangd availability and active per-controller language sessions. clangd supplies real C++ completion, definitions, references, symbols, rename, formatting, code actions and diagnostics through the maintained VS Code JSON-RPC transport. Never installs software.' }, () => language.status());
  for (const kind of ['completion', 'definition', 'hover', 'diagnostics'] as const) {
    const name = `code_${kind}`;
    tool(name, {
      description: `Ask clangd for C++ ${kind} in a controller's source file. ${CLANGD} Does not save editor text or move hardware.`,
      input,
    }, (args) => settleWithin(language.query({ ...args, kind }), `Preparing code ${kind}`, `${name} again`));
  }

  tool('code_references', {
    description: `Every use of the C++ name at a position (Find Usages), declaration included, in the controller's files: path, line, column, endLine, endColumn; uses in toolchain headers come back as { external, uri }. ${CLANGD}`,
    input,
  }, (args) => settleWithin(language.query({ ...args, kind: 'references' }), 'Finding usages', 'code_references again'));

  tool('code_symbols', {
    description: `What one C++ source file holds, as a tree: namespaces, types, functions, variables, macros — name, detail, LSP SymbolKind, the range and the name's position, children. ${CLANGD}`,
    input: file,
  }, (args) => settleWithin(language.query({ ...args, line: 1, column: 1, kind: 'symbols' }), 'Reading the file', 'code_symbols again'));

  tool('code_actions', {
    description: `The fixes and refactorings clangd offers at a position or over a range (endLine/endColumn): each with a title and the exact edits it makes (path, range, text). Only actions that edit the project's own files are listed; apply one with write_firmware. ${CLANGD}`,
    input: { ...input, endLine: z.number().int().positive().optional(), endColumn: z.number().int().positive().optional() },
  }, (args) => settleWithin(language.query({ ...args, kind: 'actions' }), 'Finding code actions', 'code_actions again'));

  tool('code_rename', {
    description: `Rename the C++ name at a position across all of the controller's files, as one step the user can undo. Refuses a name used in toolchain headers, and a name defined in the pin map generated from the schematic (rename the net instead). newName must be a valid C++ identifier. ${CLANGD}`,
    write: true,
    input: { ...input, newName: z.string().min(1).max(200) },
  }, (args) => settleWithin(applyRename(language, ctx.store, args, 'mcp'), 'Renaming', 'code_symbols or read_firmware'));

  tool('code_format', {
    description: `Reformat a C++ source file with clang-format (through clangd; a .clang-format file in the controller's folder is respected, otherwise 2-space indents). Returns the formatted text and the edits; with apply=true the file is written (one step the user can undo). The generated pin map cannot be formatted. ${CLANGD}`,
    write: true,
    input: { ...file, apply: z.boolean().optional().describe('Write the formatted text to the project (default false: only return it)') },
  }, (args) => settleWithin((async () => {
    const reply = await language.query({ partId: args.partId, path: args.path, text: args.text, line: 1, column: 1, kind: 'format' });
    const formatted = reply.result as { text: string; edits: unknown[] };
    const current = args.text ?? ctx.store.project.firmware.find((f) => f.partId === args.partId && f.path === args.path)?.content;
    const changed = formatted.text !== current;
    if (args.apply && changed) {
      if (reply.stale) throw new Error('The code changed while it was being formatted; nothing was written. Try again.');
      run({ type: 'firmware.write', partId: args.partId, path: args.path, content: formatted.text });
    }
    return { ...reply, result: { changed, applied: !!args.apply && changed, edits: formatted.edits.length, ...(args.apply ? {} : { text: formatted.text }) } };
  })(), 'Formatting', 'code_format again'));
}
