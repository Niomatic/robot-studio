import type { ReactNode } from 'react';
import { useApp, useLookup } from '@/state/store';
import { AssemblyDetails } from './AssemblyDetails';
import { NetDetails } from './NetDetails';
import { PartDetails } from './PartDetails';
import { SelectionDetails } from './SelectionDetails';
import './details.css';

/**
 * The Details panel (brief 129): what is selected, told well — when it is asked for. A click
 * never opens it: "Details" in the dock, in the right-click menu, a double-click or D does.
 * It lies over the right of the view and moves nothing in it; it follows the selection from
 * one thing to the next and goes when nothing is selected. The same panel in every place that
 * selects things: the 3D views, and the schematic — where a connection has its details too.
 */
/** `schematic`: the panel beside a schematic sheet, which shows a part as the schematic needs it (brief 182). */
export function DetailsPanel({ schematic = false }: { schematic?: boolean } = {}) {
  const open = useApp((s) => s.details);
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const selectedNet = useApp((s) => s.selectedNet);
  const lookup = useLookup();
  if (!open) return null;

  let body: ReactNode = null;
  if (selection.length > 1) body = <SelectionDetails ids={selection} />;
  else if (selection.length === 1) {
    const part = project.parts.find((p) => p.id === selection[0]);
    const def = part && lookup(part.moduleId);
    // Not keyed by the part: going from one part to the next keeps the panel, and the 3D look at the part, in place.
    if (part && def) body = <PartDetails part={part} def={def} schematic={schematic} />;
  } else {
    const assembly = project.assemblies.find((a) => a.id === selectedAssembly);
    const net = project.nets.find((n) => n.id === selectedNet);
    if (assembly) body = <AssemblyDetails key={assembly.id} assembly={assembly} />;
    else if (net) body = <NetDetails key={net.id} net={net} />;
  }
  if (!body) return null;
  return (
    <aside className="details float" aria-label="Details">
      {body}
    </aside>
  );
}
