import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { dispatch, useApp, useLookup } from '@/state/store';
import { AssemblyInspector } from './AssemblyInspector';
import { ModuleInspector } from './ModuleInspector';
import { NetInspector } from './NetInspector';
import { PartCard } from './PartCard';
import './inspector.css';

/** What the card on the right is about, or null when nothing is selected — then there is no card. */
export function useCard(): 'parts' | 'part' | 'assembly' | 'net' | 'module' | null {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedNet = useApp((s) => s.selectedNet);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const focusModule = useApp((s) => s.focusModule);
  const lookup = useLookup();
  if (selection.length > 1) return 'parts';
  if (selection.length === 1) return project.parts.some((p) => p.id === selection[0] && lookup(p.moduleId)) ? 'part' : null;
  if (selectedAssembly && project.assemblies.some((a) => a.id === selectedAssembly)) return 'assembly';
  if (selectedNet && project.nets.some((n) => n.id === selectedNet)) return 'net';
  if (focusModule && lookup(focusModule)) return 'module';
  return null;
}

/** Width of the card in pixels, as the style sheet draws it: the 3D view keeps the robot clear of it. */
export const cardWidth = (card: ReturnType<typeof useCard>, details: boolean): number => (card === null ? 0 : card === 'part' && details ? 420 : 320);

/**
 * The card on the right: whatever is selected — a part, a sub-assembly, a connection, a
 * catalogue module. With nothing selected there is no card: the work keeps the room.
 */
export function Inspector() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedNet = useApp((s) => s.selectedNet);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const focusModule = useApp((s) => s.focusModule);
  const details = useApp((s) => s.partDetails);
  const lookup = useLookup();
  const card = useCard();
  if (!card) return null;

  let body: ReactNode;
  if (card === 'parts') {
    body = (
      <div className="section">
        <div className="insp-title">{selection.length} parts selected</div>
        <div className="insp-sub mono">{selection.join(', ')}</div>
        <button className="btn danger block" style={{ marginTop: 12 }} onClick={() => void dispatch({ type: 'part.remove', ids: selection })}>
          <Trash2 size={14} /> Delete selected
        </button>
      </div>
    );
  } else if (card === 'part') {
    const part = project.parts.find((p) => p.id === selection[0])!;
    body = <PartCard key={part.id} part={part} def={lookup(part.moduleId)!} />;
  } else if (card === 'assembly') {
    body = <AssemblyInspector assembly={project.assemblies.find((a) => a.id === selectedAssembly)!} />;
  } else if (card === 'net') {
    body = <NetInspector net={project.nets.find((n) => n.id === selectedNet)!} />;
  } else {
    body = <ModuleInspector def={lookup(focusModule!)!} />;
  }
  return <aside className={`inspector float ${card === 'part' && details ? 'wide' : ''}`}>{body}</aside>;
}
