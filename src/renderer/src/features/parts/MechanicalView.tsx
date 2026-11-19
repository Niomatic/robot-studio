import { useState } from 'react';
import type { ModuleDef } from '@core/types';
import { useApp } from '@/state/store';
import { PartDesigner } from './PartDesigner';
import { PartsLibrary } from './PartsLibrary';
import './parts.css';

/** Reset local drafts when an agent or the user opens another project. */
export function Mechanical() {
  const projectId = useApp((s) => s.project!.id);
  return <PartsWorkspace key={projectId} />;
}

function PartsWorkspace() {
  const initialId = useApp.getState().project!.parts.find((p) => useApp.getState().selection.includes(p.id))?.moduleId ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const [editor, setEditor] = useState<{ source: ModuleDef | null } | null>(null);
  const back = (id?: string) => { if (id) setSelectedId(id); setEditor(null); };
  return editor ? <PartDesigner source={editor.source} onBack={back} /> : <PartsLibrary initialId={selectedId} onNew={() => setEditor({ source: null })} onEdit={(source) => setEditor({ source })} />;
}