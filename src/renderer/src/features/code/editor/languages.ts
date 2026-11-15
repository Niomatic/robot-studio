import type * as Monaco from 'monaco-editor/editor/editor.api';
import { conf as cppConf, language as cppLanguage } from 'monaco-editor/languages/definitions/cpp/cpp';
import { conf as pythonConf, language as pythonLanguage } from 'monaco-editor/languages/definitions/python/python';

/**
 * The two languages robots are programmed in here — C/C++ (Arduino sketches, ESP32, Pico) and
 * Python (a Raspberry Pi) — coloured the way JetBrains colours them (brief 116): Monaco's own
 * grammars, with what they leave plain told apart — a function where it is declared and where it
 * is called, a type, a constant, a builtin, `self`, a decorator, a docstring. Bundled with the
 * app, so a file is coloured before any language server answers; for C++ clangd's semantic
 * tokens are laid over this.
 */

type Api = typeof Monaco;
type Rules = Monaco.languages.IMonarchLanguageRule[];

const PY_BUILTINS = [
  'abs', 'all', 'any', 'bin', 'bool', 'bytearray', 'bytes', 'callable', 'chr', 'classmethod', 'dict', 'dir', 'divmod', 'enumerate', 'eval', 'exec', 'filter',
  'float', 'format', 'frozenset', 'getattr', 'globals', 'hasattr', 'hash', 'hex', 'id', 'input', 'int', 'isinstance', 'issubclass', 'iter', 'len', 'list',
  'locals', 'map', 'max', 'min', 'next', 'object', 'oct', 'open', 'ord', 'pow', 'print', 'property', 'range', 'repr', 'reversed', 'round', 'set', 'setattr',
  'slice', 'sorted', 'staticmethod', 'str', 'sum', 'super', 'tuple', 'type', 'vars', 'zip', '__import__',
];

/** Python: Monaco's grammar, its root taught declarations, calls, builtins, `self`, constants and types. */
function python(): Monaco.languages.IMonarchLanguage {
  const base = pythonLanguage as Monaco.languages.IMonarchLanguage & { tokenizer: Record<string, Rules> };
  const root: Rules = [
    { include: '@whitespace' },
    { include: '@numbers' },
    { include: '@strings' },
    [/[,:;]/, 'delimiter'],
    [/[{}[\]()]/, '@brackets'],
    [/@[a-zA-Z_][\w.]*/, 'tag'],
    [/(def)(\s+)([a-zA-Z_]\w*)/, ['keyword', 'white', 'function.declaration']],
    [/(class)(\s+)([a-zA-Z_]\w*)/, ['keyword', 'white', 'type.declaration']],
    [/[a-zA-Z_]\w*(?=\s*\()/, { cases: { '@keywords': 'keyword', '@builtins': 'builtin', '~^[A-Z]': 'type.identifier', '@default': 'function' } }],
    [/[a-zA-Z_]\w*/, { cases: { '@keywords': 'keyword', '~^(self|cls)$': 'variable.self', '~^[A-Z][A-Z0-9_]+$': 'constant', '~^[A-Z]': 'type.identifier', '@default': 'identifier' } }],
  ];
  // Triple-quoted strings are docstrings as JetBrains shows them.
  const whitespace: Rules = [
    [/\s+/, 'white'],
    [/(^#.*$)/, 'comment'],
    [/#.*$/, 'comment'],
    [/'''/, 'string.doc', '@endDocString'],
    [/"""/, 'string.doc', '@endDblDocString'],
  ];
  const doc = (quote: string): Rules => [
    [quote === "'" ? /[^']+/ : /[^"]+/, 'string.doc'],
    [quote === "'" ? /\\'/ : /\\"/, 'string.doc'],
    [quote === "'" ? /'''/ : /"""/, 'string.doc', '@popall'],
    [quote === "'" ? /'/ : /"/, 'string.doc'],
  ];
  return {
    ...base,
    builtins: PY_BUILTINS,
    tokenizer: { ...base.tokenizer, root, whitespace, endDocString: doc("'"), endDblDocString: doc('"'), numbers: [[/-?0[xX][0-9a-fA-F_]+/, 'number.hex'], [/-?0[bB][01_]+/, 'number'], [/-?(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?[jJ]?/, 'number']] },
  };
}

/** C and C++: Monaco's grammar, a name before a parenthesis taught to be a function, `uint8_t` a type, ALL_CAPS a constant. */
function cpp(): Monaco.languages.IMonarchLanguage {
  const base = cppLanguage as Monaco.languages.IMonarchLanguage & { tokenizer: Record<string, Rules> };
  const identifier = base.tokenizer.root.findIndex((r) => Array.isArray(r) && String(r[0]) === String(/[a-zA-Z_]\w*/));
  const ours: Rules = [
    [/[a-zA-Z_]\w*(?=\s*\()/, { cases: { '@keywords': { token: 'keyword.$0' }, '@default': 'function' } }],
    [/[a-zA-Z_]\w*/, { cases: { '@keywords': { token: 'keyword.$0' }, '~^[A-Z][A-Z0-9_]+$': 'constant', '~^([A-Z][a-z]\\w*|\\w+_t)$': 'type.identifier', '@default': 'identifier' } }],
  ];
  const root = [...base.tokenizer.root];
  if (identifier >= 0) root.splice(identifier, 1, ...ours);
  else root.unshift(...ours);
  return { ...base, tokenizer: { ...base.tokenizer, root } };
}

/** Registers C, C++ and Python with the grammars above (in place of Monaco's own registrations). */
export function registerLanguages(m: Api): void {
  const known = new Set(m.languages.getLanguages().map((l) => l.id));
  const add = (id: string, extensions: string[], aliases: string[]) => { if (!known.has(id)) m.languages.register({ id, extensions, aliases }); };
  add('cpp', ['.cpp', '.cc', '.cxx', '.hpp', '.hh', '.hxx', '.ino', '.h', '.c'], ['C++', 'Cpp', 'cpp']);
  add('python', ['.py', '.pyw', '.pyi'], ['Python', 'py']);
  m.languages.setLanguageConfiguration('cpp', cppConf as Monaco.languages.LanguageConfiguration);
  m.languages.setMonarchTokensProvider('cpp', cpp());
  m.languages.setLanguageConfiguration('python', pythonConf as Monaco.languages.LanguageConfiguration);
  m.languages.setMonarchTokensProvider('python', python());
}
