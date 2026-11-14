import { z } from 'zod';
import type { ToolRegistrar } from '../mcp';
import type { LanguageService } from '../language/LanguageService';
import { settleWithin } from './settle';

const input = {
  partId: z.string().min(1), path: z.string().min(1),
  line: z.number().int().positive(), column: z.number().int().positive(),
  text: z.string().max(1_048_576).optional().describe('Optional unsaved editor text; never changes the project'),
};

export function registerLanguageTools(tool: ToolRegistrar, language: LanguageService): void {
  tool('get_code_intelligence_status', { description: 'Report clangd availability and active per-controller language sessions. clangd supplies real C++ completion, definitions, hover and diagnostics through the maintained VS Code JSON-RPC transport. Never installs software.' }, () => language.status());
  for (const kind of ['completion', 'definition', 'hover', 'diagnostics'] as const) {
    const name = `code_${kind}`;
    tool(name, {
      description: `Ask clangd for C++ ${kind} in a controller's source file. Line and column are one-based UTF-16 positions. Uses that controller's isolated source/compilation workspace. A mode of generic explicitly means board headers/flags were unavailable; read warning. Returns source revision and stale state. Does not save editor text or move hardware.`,
      input,
    }, (args) => settleWithin(language.query({ ...args, kind }), `Preparing code ${kind}`, `${name} again`));
  }
}
