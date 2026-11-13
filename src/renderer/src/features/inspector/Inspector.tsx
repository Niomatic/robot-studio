import { Trash2 } from 'lucide-react';
import { dispatch, useApp, useLookup } from '@/state/store';
import { AssemblyInspector } from './AssemblyInspector';
import { ModuleInspector } from './ModuleInspector';
import { NetInspector } from './NetInspector';
import { PartInspector } from './PartInspector';
import { ProjectInspector } from './ProjectInspector';

/** The right panel: whatever is selected — a part, a sub-assembly, a net, a catalogue module — or the robot as a whole. */

export function Inspector() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedNet = useApp((s) => s.selectedNet);
  const focusModule = useApp((s) => s.focusModule);
  const lookup = useLookup();
  const selectedAssembly = useApp((s) => s.selectedAssembly);

  let body;
  if (selection.length > 1) {
    body = (
      <div className="section">
        <div className="insp-title">{selection.length} parts selected</div>
        <div className="insp-sub mono">{selection.join(', ')}</div>
        <button className="btn danger block" style={{ marginTop: 12 }} onClick={() => void dispatch({ type: 'part.remove', ids: selection })}>
          <Trash2 size={14} /> Delete selected
        </button>
      </div>
    );
  } else if (selection.length === 1) {
    const part = project.parts.find((p) => p.id === selection[0]);
    const def = part && lookup(part.moduleId);
    body = part && def ? <PartInspector key={part.id} part={part} def={def} /> : <ProjectInspector />;
  } else if (selectedAssembly && project.assemblies.some((a) => a.id === selectedAssembly)) {
    body = <AssemblyInspector assembly={project.assemblies.find((a) => a.id === selectedAssembly)!} />;
  } else if (selectedNet && project.nets.some((n) => n.id === selectedNet)) {
    body = <NetInspector net={project.nets.find((n) => n.id === selectedNet)!} />;
  } else if (focusModule && lookup(focusModule)) {
    body = <ModuleInspector def={lookup(focusModule)!} />;
  } else {
    body = <ProjectInspector />;
  }
  return <aside className="inspector">{body}</aside>;
}
