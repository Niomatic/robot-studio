import { Cpu, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { isGenerated, languageOfPath } from '../editor/sources';
import { place } from './actions';
import { useCode } from './codeStore';
import type { Controller } from './controllers';
import { BackgroundWork } from '@/shell/BackgroundWork';

interface LanguageStatus {
  available: boolean;
  version?: string;
}

/** The place's status line, as JetBrains' status bar: where the caret is and what the file is, the language server, the controller. Fixed widths: nothing jumps. */
export function StatusLine({ controller }: { controller: Controller | null }) {
  const active = useCode((s) => s.active);
  const caret = useCode((s) => s.caret);
  const project = useApp((s) => s.project)!;
  const [clangd, setClangd] = useState<LanguageStatus | null>(null);
  useEffect(() => {
    void client.call<LanguageStatus>('language.status').then(setClangd, () => setClangd({ available: false }));
  }, []);
  const model = place.editor?.getModel();
  const options = model?.getOptions();
  const python = active && languageOfPath(active.path) === 'python';
  const server = python ? { on: false, text: 'Python · no language server yet' } : clangd ? { on: clangd.available, text: clangd.available ? `C++ · clangd ${clangd.version ?? ''}`.trim() : 'C++ · clangd not found' } : { on: false, text: 'C++' };
  const path = active ? `${project.name} › code › ${active.partId} › ${active.path}` : project.name;

  return (
    <footer className="ide-status">
      <div className="ide-status-group">
        <span className="path" title={path}>{path}</span>
        <BackgroundWork />
      </div>
      <div className="ide-status-group ide-status-end" role="group" aria-label="Editor status" tabIndex={active ? 0 : undefined}>
        {active && (
          <>
            <button className="pos" title="Go to Line:Column (Ctrl+G)" onClick={() => { place.editor?.focus(); place.editor?.trigger('keyboard', 'editor.action.gotoLine', null); }}>
              {caret.line}:{caret.column}
            </button>
            <span>{model?.getEOL() === '\r\n' ? 'CRLF' : 'LF'}</span>
            <span>UTF-8</span>
            <span>{options ? `${options.tabSize} ${options.insertSpaces ? 'spaces' : 'tab'}` : ''}</span>
            {isGenerated(project, active) && (
              <span>
                <Lock size={11} /> Read only
              </span>
            )}
            <span title={python ? 'Completion and checks for Python are not built yet.' : clangd?.available ? 'Completion, usages, rename, formatting and checks come from clangd' : 'Install clangd or set ROBOT_STUDIO_CLANGD'}>
              <i className={`dot${server.on ? ' on' : ''}`} />
              {server.text}
            </span>
          </>
        )}
        {controller && (
          <span title={controller.def.programmable?.fqbn ?? ''}>
            <Cpu size={12} /> {controller.part.id} · {controller.def.name}
          </span>
        )}
      </div>
    </footer>
  );
}
