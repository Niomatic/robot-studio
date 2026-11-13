import { Cpu, FilePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { pinMapFileName } from '@core/pinmap';
import type { FirmwareFile, ModuleDef, PartInstance } from '@core/types';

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

/** The controllers of the project and the source files of each. */
export function FilePane({ controllers, files, active, onOpen, onCreate, onDelete }: FilePaneProps) {
  const [naming, setNaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const isActive = (partId: string, path: string) => active?.partId === partId && active.path === path;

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
                <div key={f.path} className={`file-item ${isActive(part.id, f.path) ? 'active' : ''}`} onClick={() => onOpen({ partId: part.id, path: f.path })}>
                  {f.path}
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
            <div className={`file-item ${isActive(part.id, mapName) ? 'active' : ''}`} onClick={() => onOpen({ partId: part.id, path: mapName })} title="Generated from the schematic">
              {mapName}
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
