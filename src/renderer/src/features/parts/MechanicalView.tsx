import { useApp } from '@/state/store';
import { PartsLibrary } from './PartsLibrary';
import './parts.css';

/** Reset local drafts when an agent or the user opens another project. */
export function Mechanical() {
  const projectId = useApp((s) => s.project!.id);
  return <PartsWorkspace key={projectId} />;
}

function PartsWorkspace() {
  const { project, selection, openWindow } = useApp.getState();
  const initialId = project?.parts.find((p) => selection.includes(p.id))?.moduleId ?? null;
  return <PartsLibrary initialId={initialId} onNew={() => openWindow({ newDesign: crypto.randomUUID() })} />;
}
