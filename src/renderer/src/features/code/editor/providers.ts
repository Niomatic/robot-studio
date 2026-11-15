import { fileLinks } from '@core/codeLinks';
import { pinAssignments } from '@core/pinmap';
import { makeLookup } from '@core/project';
import { inputName } from '@core/controls';
import { codeOutline } from '@/features/project/codeOutline';
import { useApp } from '@/state/store';
import { monaco } from '../monaco';
import { lspRange, query, toRange, warnOnce } from './clangd';
import { ensureModel, refOfUri, sourceOf, uriOf } from './sources';

/**
 * The language features of the studio's source files, each one a Monaco provider: what clangd
 * knows about C++ (brief 116 — the whole protocol, not four requests of it), and what the
 * robot knows about the code — the pins a name stands for, the motions and controls a
 * function serves. Registered once for every editor of the window.
 */

type Located = { path?: string; external?: boolean; uri?: string; line: number; column: number; endLine?: number; endColumn?: number };

const kinds = monaco.languages.CompletionItemKind;
const completionKinds = [kinds.Text, kinds.Method, kinds.Function, kinds.Constructor, kinds.Field, kinds.Variable, kinds.Class, kinds.Interface, kinds.Module, kinds.Property, kinds.Unit, kinds.Value, kinds.Enum, kinds.Keyword, kinds.Snippet, kinds.Color, kinds.File, kinds.Reference, kinds.Folder, kinds.EnumMember, kinds.Constant, kinds.Struct, kinds.Event, kinds.Operator, kinds.TypeParameter];

/** Places in project files as Monaco locations (their models made, so a peek can show them); a toolchain header is said, not opened. */
function locations(model: monaco.editor.ITextModel, result: Located[] | null | undefined): monaco.languages.Location[] {
  const source = sourceOf(model);
  if (!source) return [];
  const list = result ?? [];
  const external = list.find((item) => item.external);
  if (external && !list.some((item) => item.path)) warnOnce(`That is declared in a toolchain header (${external.uri}). Only the project's files open here.`);
  return list.flatMap((item) => {
    if (!item.path) return [];
    const ref = { partId: source.partId, path: item.path };
    if (!ensureModel(ref)) return [];
    return [{ uri: uriOf(source.projectId, ref), range: toRange(item) }];
  });
}

const hoverContents = (contents: any): monaco.IMarkdownString[] =>
  (Array.isArray(contents) ? contents : [contents]).map((item: any) => ({ value: typeof item === 'string' ? item : item.language ? ['```' + item.language, item.value, '```'].join('\n') : item.value, isTrusted: false }));

/* ---------- semantic tokens: clangd's legend mapped onto a fixed one ---------- */

const TOKEN_TYPES = ['namespace', 'type', 'class', 'enum', 'interface', 'struct', 'typeParameter', 'parameter', 'variable', 'property', 'enumMember', 'event', 'function', 'method', 'macro', 'keyword', 'modifier', 'comment', 'string', 'number', 'regexp', 'operator', 'concept', 'unknown', 'bracket', 'label'];
const TOKEN_MODIFIERS = ['declaration', 'definition', 'readonly', 'static', 'deprecated', 'abstract', 'async', 'modification', 'documentation', 'defaultLibrary', 'deduced', 'virtual', 'dependentName', 'usedAsMutableReference', 'usedAsMutablePointer', 'constructorOrDestructor', 'userDefined', 'functionScope', 'classScope', 'fileScope', 'globalScope'];

/** clangd's tokens in our legend: a type it names that we do not know becomes `unknown`, an unknown modifier is dropped. */
export function remapTokens(data: number[], legend: { tokenTypes: string[]; tokenModifiers: string[] }): Uint32Array {
  const out = new Uint32Array(data.length);
  const unknown = TOKEN_TYPES.indexOf('unknown');
  for (let i = 0; i + 4 < data.length; i += 5) {
    out[i] = data[i];
    out[i + 1] = data[i + 1];
    out[i + 2] = data[i + 2];
    const type = TOKEN_TYPES.indexOf(legend.tokenTypes[data[i + 3]]);
    out[i + 3] = type < 0 ? unknown : type;
    let mods = 0;
    for (let bit = 0; bit < legend.tokenModifiers.length; bit++) {
      if (!(data[i + 4] & (1 << bit))) continue;
      const ours = TOKEN_MODIFIERS.indexOf(legend.tokenModifiers[bit]);
      if (ours >= 0) mods |= 1 << ours;
    }
    out[i + 4] = mods;
  }
  return out;
}

/* ---------- the robot in the code ---------- */

function linksOf(model: monaco.editor.ITextModel) {
  const source = sourceOf(model);
  const state = useApp.getState();
  if (!source || !state.project || state.project.id !== source.projectId) return null;
  const lookup = makeLookup(state.project, (id) => state.catalog.find((m) => m.id === id));
  return { source, lookup, project: state.project, links: fileLinks(state.project, lookup, source.partId, source.path, model.getValue()) };
}

/** The function a line is in: the last one that starts at or above it. */
function functionLine(model: monaco.editor.ITextModel, line: number): number {
  const fns = codeOutline(sourceOf(model)?.path ?? '', model.getValue()).functions.filter((f) => f.line <= line);
  return fns.length ? fns[fns.length - 1].line : line;
}

export const COMMAND_MOTION = 'robot.code.showMotion';
export const COMMAND_ROBOT = 'robot.code.showRobot';

// A hot update of this module must not leave the old providers behind (each would answer again): the last set goes first.
const scope = globalThis as { __robotStudioProviders?: monaco.IDisposable[] };
scope.__robotStudioProviders?.forEach((r) => r.dispose());

const registrations: monaco.IDisposable[] = [
  monaco.languages.registerCompletionItemProvider('cpp', {
    triggerCharacters: ['.', '>', ':'],
    async provideCompletionItems(model, position, _context, token) {
      const reply = await query(model, 'completion', { line: position.lineNumber, column: position.column });
      if (!reply || token.isCancellationRequested) return { suggestions: [] };
      const items = Array.isArray(reply.result) ? reply.result : reply.result?.items ?? [];
      const word = model.getWordUntilPosition(position);
      const fallback = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
      return { incomplete: reply.result?.isIncomplete ?? false, suggestions: items.slice(0, 500).map((item: any) => ({
        label: item.label.trim(), kind: completionKinds[(item.kind ?? 1) - 1] ?? kinds.Text,
        insertText: item.textEdit?.newText ?? item.insertText ?? item.label.trim(),
        range: item.textEdit?.range ? model.validateRange(lspRange(item.textEdit.range)) : fallback,
        detail: item.detail, filterText: item.filterText, sortText: item.sortText,
        documentation: typeof item.documentation === 'string' ? item.documentation : item.documentation?.value,
        ...(item.additionalTextEdits ? { additionalTextEdits: item.additionalTextEdits.map((edit: any) => ({ range: model.validateRange(lspRange(edit.range)), text: edit.newText })) } : {}),
      })) };
    },
  }),
  monaco.languages.registerDefinitionProvider('cpp', {
    async provideDefinition(model, position, token) {
      const reply = await query<Located[]>(model, 'definition', { line: position.lineNumber, column: position.column });
      return reply && !token.isCancellationRequested ? locations(model, reply.result) : [];
    },
  }),
  monaco.languages.registerTypeDefinitionProvider('cpp', {
    async provideTypeDefinition(model, position, token) {
      const reply = await query<Located[]>(model, 'typeDefinition', { line: position.lineNumber, column: position.column });
      return reply && !token.isCancellationRequested ? locations(model, reply.result) : [];
    },
  }),
  monaco.languages.registerImplementationProvider('cpp', {
    async provideImplementation(model, position, token) {
      const reply = await query<Located[]>(model, 'implementation', { line: position.lineNumber, column: position.column });
      return reply && !token.isCancellationRequested ? locations(model, reply.result) : [];
    },
  }),
  monaco.languages.registerReferenceProvider('cpp', {
    async provideReferences(model, position, _context, token) {
      const reply = await query<Located[]>(model, 'references', { line: position.lineNumber, column: position.column });
      return reply && !token.isCancellationRequested ? locations(model, reply.result) : [];
    },
  }),
  monaco.languages.registerHoverProvider('cpp', {
    async provideHover(model, position, token) {
      const reply = await query(model, 'hover', { line: position.lineNumber, column: position.column });
      if (!reply?.result?.contents || token.isCancellationRequested) return null;
      return { contents: hoverContents(reply.result.contents), ...(reply.result.range ? { range: model.validateRange(lspRange(reply.result.range)) } : {}) };
    },
  }),
  monaco.languages.registerDocumentHighlightProvider('cpp', {
    async provideDocumentHighlights(model, position, token) {
      const reply = await query<{ line: number; column: number; endLine: number; endColumn: number; kind?: number }[]>(model, 'highlights', { line: position.lineNumber, column: position.column });
      if (!reply || token.isCancellationRequested) return [];
      return (reply.result ?? []).map((h) => ({ range: toRange(h), kind: Math.max(0, (h.kind ?? 1) - 1) as monaco.languages.DocumentHighlightKind }));
    },
  }),
  monaco.languages.registerSignatureHelpProvider('cpp', {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [')'],
    async provideSignatureHelp(model, position, token) {
      const reply = await query(model, 'signature', { line: position.lineNumber, column: position.column });
      const help = reply?.result;
      if (!help?.signatures?.length || token.isCancellationRequested) return null;
      const doc = (d: any) => (typeof d === 'string' ? d : d?.value ? { value: d.value } : undefined);
      return {
        value: {
          activeSignature: help.activeSignature ?? 0,
          activeParameter: help.activeParameter ?? 0,
          signatures: help.signatures.map((s: any) => ({ label: s.label, documentation: doc(s.documentation), parameters: (s.parameters ?? []).map((p: any) => ({ label: p.label, documentation: doc(p.documentation) })), ...(s.activeParameter !== undefined ? { activeParameter: s.activeParameter } : {}) })),
        },
        dispose() {},
      };
    },
  }),
  monaco.languages.registerDocumentFormattingEditProvider('cpp', {
    displayName: 'clang-format',
    async provideDocumentFormattingEdits(model, _options, token) {
      const reply = await query<{ edits: { line: number; column: number; endLine: number; endColumn: number; text: string }[] }>(model, 'format');
      if (!reply || token.isCancellationRequested) return [];
      return reply.result.edits.map((e) => ({ range: toRange(e), text: e.text }));
    },
  }),
  monaco.languages.registerCodeActionProvider('cpp', {
    async provideCodeActions(model, range, _context, token) {
      const reply = await query<{ title: string; kind?: string; isPreferred?: boolean; edits: (Located & { text: string })[] }[]>(model, 'actions', { line: range.startLineNumber, column: range.startColumn, endLine: range.endLineNumber, endColumn: range.endColumn });
      const source = sourceOf(model);
      if (!reply || !source || token.isCancellationRequested) return { actions: [], dispose() {} };
      const actions = reply.result.flatMap((a) => {
        const edits = a.edits.flatMap((e) => {
          const ref = { partId: source.partId, path: e.path! };
          const target = e.path && ensureModel(ref);
          return target ? [{ resource: target.uri, versionId: undefined, textEdit: { range: toRange(e), text: e.text } }] : [];
        });
        return edits.length ? [{ title: a.title, kind: a.kind ?? 'quickfix', isPreferred: a.isPreferred, edit: { edits } }] : [];
      });
      return { actions, dispose() {} };
    },
  }),
  monaco.languages.registerInlayHintsProvider('cpp', {
    async provideInlayHints(model, range, token) {
      const reply = await query<{ line: number; column: number; label: string; kind?: number; paddingLeft?: boolean; paddingRight?: boolean }[]>(model, 'inlayHints', { line: range.startLineNumber, column: 1, endLine: range.endLineNumber, endColumn: model.getLineMaxColumn(range.endLineNumber) });
      if (!reply || token.isCancellationRequested) return { hints: [], dispose() {} };
      // Only the asked range: Monaco asks range by range and would show a hint once per range it is in.
      return { hints: reply.result.filter((h) => range.containsPosition({ lineNumber: h.line, column: h.column })).map((h) => ({ position: { lineNumber: h.line, column: h.column }, label: h.label, kind: h.kind as monaco.languages.InlayHintKind | undefined, paddingLeft: h.paddingLeft, paddingRight: h.paddingRight })), dispose() {} };
    },
  }),
  monaco.languages.registerDocumentSemanticTokensProvider('cpp', {
    getLegend: () => ({ tokenTypes: TOKEN_TYPES, tokenModifiers: TOKEN_MODIFIERS }),
    async provideDocumentSemanticTokens(model, _lastResultId, token) {
      const reply = await query<{ legend: { tokenTypes: string[]; tokenModifiers: string[] }; data: number[] }>(model, 'semanticTokens');
      if (!reply?.result?.data || token.isCancellationRequested) return null;
      return { data: remapTokens(reply.result.data, reply.result.legend) };
    },
    releaseDocumentSemanticTokens() {},
  }),
  monaco.languages.registerFoldingRangeProvider('cpp', {
    async provideFoldingRanges(model, _context, token) {
      const reply = await query<{ startLine: number; endLine: number; kind?: string }[]>(model, 'folding');
      if (!reply || token.isCancellationRequested) return [];
      const kind = (k?: string) => (k === 'comment' ? monaco.languages.FoldingRangeKind.Comment : k === 'imports' ? monaco.languages.FoldingRangeKind.Imports : k === 'region' ? monaco.languages.FoldingRangeKind.Region : undefined);
      return reply.result.filter((r) => r.endLine > r.startLine).map((r) => ({ start: r.startLine, end: r.endLine, kind: kind(r.kind) }));
    },
  }),
  // What a pin's name stands for: the wire it drives, from the schematic.
  ...(['cpp', 'python'] as const).map((language) =>
    monaco.languages.registerHoverProvider(language, {
      provideHover(model, position) {
        const word = model.getWordAtPosition(position);
        const source = sourceOf(model);
        const state = useApp.getState();
        if (!word || !source || !state.project || !/^PIN_/.test(word.word)) return null;
        const lookup = makeLookup(state.project, (id) => state.catalog.find((m) => m.id === id));
        const pin = pinAssignments(state.project, lookup, source.partId).find((p) => p.define === word.word);
        if (!pin) return null;
        return {
          range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
          contents: [{ value: `**${source.partId}.${pin.pinId}** · GPIO ${pin.gpio} → ${pin.peers.join(', ')}  \nNet **${pin.net}**, from the schematic` }],
        };
      },
    }),
  ),
  // Code vision: above a function, the motions whose steps it does and the controls it handles.
  ...(['cpp', 'python'] as const).map((language) =>
    monaco.languages.registerCodeLensProvider(language, {
      provideCodeLenses(model) {
        const found = linksOf(model);
        if (!found) return { lenses: [], dispose() {} };
        const byLine = new Map<number, { motions: Map<string, string>; steps: Set<string>; controls: string[] }>();
        const at = (line: number) => {
          const key = functionLine(model, line);
          if (!byLine.has(key)) byLine.set(key, { motions: new Map(), steps: new Set(), controls: [] });
          return byLine.get(key)!;
        };
        for (const m of found.links.motions) {
          const entry = at(m.line);
          entry.motions.set(m.motionId, m.motion);
          entry.steps.add(m.step);
        }
        for (const c of found.links.controls) if (c.line) at(c.line).controls.push(c.input ? `${c.name} (${inputName(c.input)})` : c.name);
        const lenses: monaco.languages.CodeLens[] = [];
        for (const [line, entry] of byLine) {
          const range = new monaco.Range(line, 1, line, 1);
          if (entry.motions.size) {
            const first = [...entry.motions.keys()][0];
            lenses.push({ range, command: { id: COMMAND_MOTION, title: `◆ ${[...entry.motions.values()].join(' · ')} — ${entry.steps.size === 1 ? [...entry.steps][0] : `${entry.steps.size} steps`}`, tooltip: 'The motions whose flow points into this function — opens Motion', arguments: [first] } });
          }
          if (entry.controls.length) lenses.push({ range, command: { id: COMMAND_ROBOT, title: `● ${entry.controls.join(' · ')}`, tooltip: 'Controls this function handles' } });
        }
        return { lenses, dispose() {} };
      },
    }),
  ),
  monaco.editor.registerCommand(COMMAND_MOTION, (_accessor, motionId: string) => {
    const s = useApp.getState();
    s.setWorkspace('motion');
    s.setPlayingMotion(motionId);
  }),
  monaco.editor.registerEditorOpener({
    openCodeEditor(_editor, resource, selection) {
      const ref = refOfUri(resource);
      if (!ref) return false;
      const line = selection && ('lineNumber' in selection ? selection.lineNumber : selection.startLineNumber);
      useApp.getState().openCode({ ...ref, line: line || 1 });
      return true;
    },
  }),
];

scope.__robotStudioProviders = registrations;
