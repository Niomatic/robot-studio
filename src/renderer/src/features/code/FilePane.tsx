import { AppWindow, Cpu, FilePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { pinMapFileName } from '@core/pinmap';
import type { FirmwareFile, ModuleDef, PartInstance } from '@core/types';
import { viewKey } from '@core/windows';
import { tearOff } from '@/features/windows/tearOff';
import { useApp } from '@/state/store';

export interface Controller {
  part: PartInstance;
  def: ModuleDef;
}

export interface OpenFile {
  partId: string;
  path: string;
}

interface FilePaneProps {
  controllers: Controller[];
  files: FirmwareFile[];
  active: OpenFile | null;
  onOpen(file: OpenFile): void;
  onCreate(partId: string, path: string): void;
  onDelete(file: OpenFile): void;
}

/** The controllers of the project and the source files of each. A file dragged out of the list becomes a window of its own (brief 115). */
export function FilePane({ controllers, files, active, onOpen, onCreate, onDelete }: FilePaneProps) {
  const [naming, setNaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const isActive = (partId: string, path: string) => active?.partId === partId && active.path === path;
  const windows = useApp((s) => s.windows);
  /** The mark of a file that has a window of its own. */
  const outMark = (partId: string, path: string) =>
    windows.some((w) => w.id === viewKey({ file: { partId, path } })) && (
      <span className="out-mark" title="Also open in a window of its own">
        <AppWindow size={11} />
      </span>
    );

  const finishNaming = (partId: string) => {
    const path = name.trim();
    setNaming(null);
    setName('');
    if (path) onCreate(partId, path);
  };

  return (
    <div className="file-pane">
      <div className="panel-head">Controllers</div>
      {controllers.map(({ part, def }) => {
        const mapName = pinMapFileName(def);
        return (
          <div key={part.id} style={{ marginBottom: 8 }}>
            <div className="ctrl-head">
              <Cpu size={14} className="muted" />
              <span className="ref">{part.id}</span>
              <span className="name">{def.name}</span>
              <button className="icon-btn sm" title="New file" onClick={() => setNaming(part.id)}>
                <FilePlus size={13} />
              </button>
            </div>
            {files
              .filter((f) => f.partId === part.id)
              .map((f) => (
                <div key={f.path} className={`file-item ${isActive(part.id, f.path) ? 'active' : ''}`} onClick={() => onOpen({ partId: part.id, path: f.path })} {...tearOff({ file: { partId: part.id, path: f.path } }, f.path, '.file-pane')}>
                  {f.path}
                  {outMark(part.id, f.path)}
                  <span className="row-actions">
                    <button
                      className="icon-btn sm"
                      title="Delete file"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete({ partId: part.id, path: f.path });
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                </div>
              ))}
            <div className={`file-item ${isActive(part.id, mapName) ? 'active' : ''}`} onClick={() => onOpen({ partId: part.id, path: mapName })} title="Generated from the schematic" {...tearOff({ file: { partId: part.id, path: mapName } }, mapName, '.file-pane')}>
              {mapName}
              {outMark(part.id, mapName)}
              <span className="gen">generated</span>
            </div>
            {naming === part.id && (
              <div style={{ padding: '4px 10px 4px 22px' }}>
                <input
                  className="input mono"
                  autoFocus
                  placeholder="motor.h"
                  value={name}
                  spellCheck={false}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => finishNaming(part.id)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') {
                      setName('');
                      setNaming(null);
                    }
                  }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
