import { Box, CircuitBoard, Layers, PanelLeft, PanelRight, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import { AnnotateButton } from '@/features/annotate/AnnotateButton';

interface Props { name: string; boardId: string; mode: '2d' | '3d'; setMode(mode: '2d' | '3d'): void; setup(): void; properties(): void; navigator?(): void; navigatorOpen?: boolean; propertiesOpen?: boolean; children: ReactNode }
export function BoardToolbar({ name, boardId, mode, setMode, setup, properties, navigator, navigatorOpen, propertiesOpen, children }: Props) {
  return <header className="pcb-commandbar">
    {navigator && <button className="icon-btn" title="Toggle PCB navigator" aria-label="Toggle PCB navigator" aria-pressed={navigatorOpen} onClick={navigator}><PanelLeft size={16} /></button>}
    <div className="pcb-document-title"><CircuitBoard size={18} /><span><b>{name}</b><small>{boardId} · PCB document</small></span></div>
    <div className="pcb-mode-switch" aria-label="PCB view mode"><button title="2D layout (2)" aria-pressed={mode === '2d'} className={mode === '2d' ? 'active' : ''} onClick={() => setMode('2d')}><Layers size={13} />2D Layout</button><button title="3D board (3)" aria-pressed={mode === '3d'} className={mode === '3d' ? 'active' : ''} onClick={() => setMode('3d')}><Box size={14} />3D Board</button></div>
    <div className="pcb-command-actions"><AnnotateButton /><button className="btn sm" onClick={setup}><SlidersHorizontal size={13} />Board setup</button>{children}<button className="btn sm pcb-properties-toggle" title="Toggle properties and view configuration" aria-label="Toggle PCB properties" aria-pressed={propertiesOpen} onClick={properties}><PanelRight size={14} />Properties</button></div>
  </header>;
}
