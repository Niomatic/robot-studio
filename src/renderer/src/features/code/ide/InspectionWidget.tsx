import { Check, ChevronDown, ChevronUp, CircleAlert, TriangleAlert } from 'lucide-react';
import { sameRef } from '../editor/sources';
import { runAction } from './actions';
import { useCode } from './codeStore';
import type { Problem } from './useMarkers';

/** The open file's errors and warnings at the editor's top right, as JetBrains shows them; a click goes to the next (F2). */
export function InspectionWidget({ markers }: { markers: Problem[] }) {
  const active = useCode((s) => s.active);
  if (!active) return null;
  const here = markers.filter((m) => sameRef(m, active));
  const errors = here.filter((m) => m.severity === 'error').length;
  const warnings = here.filter((m) => m.severity === 'warning').length;
  return (
    <div className="ide-inspect" title={errors || warnings ? 'Problems in this file — F2 goes to the next, Shift+F2 back' : 'clangd and the last build found nothing wrong in this file'}>
      {errors > 0 && (
        <button className="err" onClick={() => runAction('editor.action.marker.next')}>
          <CircleAlert size={13} /> {errors}
        </button>
      )}
      {warnings > 0 && (
        <button className="warn" onClick={() => runAction('editor.action.marker.next')}>
          <TriangleAlert size={13} /> {warnings}
        </button>
      )}
      {errors + warnings > 0 ? (
        <>
          <button onClick={() => runAction('editor.action.marker.prev')} title="Previous problem (Shift+F2)"><ChevronUp size={13} /></button>
          <button onClick={() => runAction('editor.action.marker.next')} title="Next problem (F2)"><ChevronDown size={13} /></button>
        </>
      ) : (
        <span className="ok"><Check size={13} /></span>
      )}
    </div>
  );
}
