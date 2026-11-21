import { FileX } from 'lucide-react';
import { useMemo } from 'react';
import { generatedSource, isGeneratedPath } from '@core/codegen';
import { viewKey, type CodeFile } from '@core/windows';
import '@/features/windows/windows.css';
import { request, useApp, useLookup } from '@/state/store';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { Editor } from './Editor';
import { useDebouncedSave } from './useDebouncedSave';

const NO_DIAGNOSTICS: never[] = [];

/**
 * One source file of a controller in a window of its own (brief 115), saved as it is
 * typed, marked by the compiler and following what an agent writes. Building and
 * programming stay in the Code place.
 */
export function FileWindow({ file }: { file: CodeFile }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const all = useApp((s) => s.firmware?.results?.[file.partId]?.diagnostics);
  const diagnostics = useMemo(() => all?.filter((d) => d.file === file.path) ?? NO_DIAGNOSTICS, [all, file.path]);
  const save = useDebouncedSave();

  const part = project.parts.find((p) => p.id === file.partId);
  const def = part && lookup(part.moduleId);
  const source = project.firmware.find((f) => f.partId === file.partId && f.path === file.path);
  const generated = !source && isGeneratedPath(def, file.path);

  return (
    <div className="editor-pane file-window">
      <div className="editor-pane code-file-content">
        {def?.programmable && (generated || source) ? (
          <Editor
            key={`${project.id}:${file.partId}:${file.path}`}
            sourceFile={file}
            value={generated ? (generatedSource(project, lookup, file.partId, file.path) ?? '') : source!.content}
            language={file.path.endsWith('.py') ? 'python' : 'cpp'}
            readOnly={generated}
            diagnostics={diagnostics}
            reveal={null}
            dockPadding
            onEdit={(content) => !generated && save.edit(file, content)}
            isPending={save.isPending}
            lastSent={save.lastSent}
          />
        ) : (
          <div className="view">
            <div className="empty">
              <div className="box">
                <div className="ico"><FileX size={26} /></div>
                <h3>This file is not in the project</h3>
                <p>{file.partId} has no file “{file.path}” in the project that is open. It comes back here if it is made again.</p>
                <button className="btn" onClick={() => void request('window.close', { id: viewKey({ file }) })}>
                  Close this window
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <WorkspaceDock label="File tools" />
    </div>
  );
}
