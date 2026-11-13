import type { PartInstance } from '@core/types';
import { assemblyLabel } from '@/features/inspector/AssemblyInspector';
import { dispatch, useApp } from '@/state/store';

/** Which sub-assembly a part lives in; shown only once the robot has sub-assemblies. */
export function BelongsTo({ part }: { part: PartInstance }) {
  const project = useApp((s) => s.project)!;
  if (!project.assemblies.length) return null;
  return (
    <div className="field" style={{ marginTop: 10, marginBottom: 0 }}>
      <label>Belongs to</label>
      <select className="input" value={part.assemblyId ?? ''} onChange={(e) => void dispatch({ type: 'assembly.assign', partIds: [part.id], assemblyId: e.target.value || null })}>
        <option value="">Robot (top level)</option>
        {project.assemblies.map((a) => (
          <option key={a.id} value={a.id}>
            {assemblyLabel(project, a.id)}
          </option>
        ))}
      </select>
    </div>
  );
}
