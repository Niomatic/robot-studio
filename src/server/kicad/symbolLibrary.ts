import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

interface NativeSymbol { libraryId?: string; getString?(): string }
interface NativePage { symbols?: NativeSymbol[]; libSymbols?: { symbols?: NativeSymbol[] } }

function notices(): string {
  const resources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const roots = [resolve(process.cwd(), 'third_party/kicad-symbols'), resolve(import.meta.dirname, '../../../third_party/kicad-symbols'), ...(resources ? [join(resources, 'kicad-symbols')] : [])];
  const root = roots.find((root) => existsSync(join(root, 'NOTICE.md')) && existsSync(join(root, 'LICENSE.md')));
  if (!root) throw new Error('Bundled schematic symbol notices are unavailable. Include third_party/kicad-symbols with the application.');
  return 'Robot Studio schematic symbol notices\n\n' + readFileSync(join(root, 'NOTICE.md'), 'utf8') + '\n\n' + readFileSync(join(root, 'LICENSE.md'), 'utf8');
}

/** Custom cached symbols become a matching local library, with the source notices retained. */
export function symbolLibrary(pages: NativePage[], SymbolLibId: new (value: string) => unknown): Record<string, string> {
  const localSymbols = new Map<string, string>();
  for (const output of pages) for (const library of output.libSymbols?.symbols ?? []) {
    const old = library.libraryId, name = old?.slice((old.lastIndexOf(':') ?? -1) + 1);
    if (!old || !name || !library.getString) throw new Error('Native symbol library identity was lost.');
    library.libraryId = `RobotStudio:${name}`;
    for (const symbol of output.symbols ?? []) if (symbol.libraryId === old) Reflect.set(symbol, 'libraryId', new SymbolLibId(library.libraryId));
    const text = library.getString().replace(/^\(symbol\s+"[^"\r\n]*"/, `(symbol ${JSON.stringify(name)}`);
    if (localSymbols.has(name) && localSymbols.get(name) !== text) throw new Error('Native symbol library names collide across drawing pages.');
    localSymbols.set(name, text);
  }
  return {
    'RobotStudio.kicad_sym': `(kicad_symbol_lib (version 20241209) (generator "robot_studio")\n${[...localSymbols.values()].join('\n')}\n)\n`,
    'sym-lib-table': '(sym_lib_table\n  (version 7)\n  (lib (name "RobotStudio")(type "KiCad")(uri "${KIPRJMOD}/RobotStudio.kicad_sym")(options "")(descr "Robot Studio snapshot symbols"))\n)\n',
    'symbol-notices.txt': notices(),
  };
}
