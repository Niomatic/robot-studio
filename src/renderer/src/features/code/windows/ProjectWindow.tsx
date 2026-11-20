import { AppWindow, ChevronDown, ChevronRight, Cpu, FilePlus, Lock, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { viewKey } from '@core/windows';
import { tearOff } from '@/features/windows/tearOff';
import { dispatch, useApp } from '@/state/store';
import { refKey, sameRef } from '../editor/sources';
import { place } from '../ide/actions';
import { useCode } from '../ide/codeStore';
import { filesOf, type Controller } from '../ide/controllers';
import { FileIcon } from '../ide/FileIcon';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

/** Project (Alt+1): the controllers of the robot and the source files of each, the files generated from the design last. A file dragged out of it becomes a window of its own (brief 115). */
export function ProjectWindow({ controllers }: { controllers: Controller[] }) {
  const firmware = useApp((s) => s.project!.firmware);
  const active = useCode((s) => s.active);
  const authors = useCode((s) => s.authors);
  const open = useCode((s) => s.openFile);
  const windows = useApp((s) => s.windows);
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [naming, setNaming] = useState<string | null>(null);

  const create = async (partId: string, name: string) => {
    setNaming(null);
    const path = name.trim();
    if (!path) return;
    if (await dispatch({ type: 'firmware.write', partId, path, content: '' })) open({ partId, path }, { line: 1 });
  };
  // Deleting is one step of the project's history: Ctrl+Z outside the editor brings the file back.
  const remove = (partId: string, path: string) => {
    place.saver?.flush();
    void dispatch({ type: 'firmware.remove', partId, path });
  };

  return (
    <ToolWindowFrame id="project">
      <div className="ide-tree">
        {controllers.map((c) => {
          const shut = folded.has(c.part.id);
          return (
            <div key={c.part.id}>
              <div className="ide-row ctrl" onClick={() => setFolded((f) => { const n = new Set(f); if (shut) n.delete(c.part.id); else n.add(c.part.id); return n; })}>
                {shut ? <ChevronRight size={13} className="muted" /> : <ChevronDown size={13} className="muted" />}
                <Cpu size={14} className="chip" />
                <b>{c.part.id}</b>
                <span className="meta">{c.def.name}</span>
                <button className="icon-btn sm act" title="New file" onClick={(e) => { e.stopPropagation(); setNaming(c.part.id); }}>
                  <FilePlus size={13} />
                </button>
              </div>
              {!shut &&
                filesOf(c, firmware).map((f) => (
                  <div key={refKey(f)} className={`ide-row file${sameRef(f, active) ? ' sel' : ''}`} onClick={() => open(f)} title={f.generated ? `Generated from ${f.from}: ${f.what}. Read only — change ${f.from} and it follows` : `${f.path} — drag it out for a window of its own`} {...tearOff({ file: { partId: f.partId, path: f.path } }, f.path, '.ide-tw')}>
                    <FileIcon path={f.path} />
                    <span>{f.path}</span>
                    {windows.some((w) => w.id === viewKey({ file: { partId: f.partId, path: f.path } })) && (
                      <span className="out-mark" title="Also open in a window of its own">
                        <AppWindow size={11} />
                      </span>
                    )}
                    {f.generated && (
                      <>
                        <Lock size={11} className="muted" />
                        <span className="meta">from {f.from}</span>
                      </>
                    )}
                    {authors[refKey(f)]?.marks.includes('agent') && <i className="ide-adot" title="Changed by an agent" />}
                    {!f.generated && (
                      <button className="icon-btn sm act" title="Delete file — Ctrl+Z outside the editor brings it back" onClick={(e) => { e.stopPropagation(); remove(f.partId, f.path); }}>
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
              {naming === c.part.id && (
                <div className="ide-row naming">
                  <input
                    className="input mono"
                    autoFocus
                    placeholder="motor.h"
                    spellCheck={false}
                    onBlur={(e) => void create(c.part.id, e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      if (e.key === 'Escape') setNaming(null);
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </ToolWindowFrame>
  );
}
