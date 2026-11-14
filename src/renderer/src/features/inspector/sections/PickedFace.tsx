import { Plus } from 'lucide-react';
import { describeFace, portFromFace } from '@core/facePort';
import type { Topology } from '@core/solid';
import type { ModuleDef, PartInstance } from '@core/types';
import { request, useApp } from '@/state/store';
import { faceFromPick, useGeometry } from '@/three/topology';

/**
 * The face that was picked on this part in the 3D view: what it is, where it is, and the
 * way to turn it into a mounting point — a port other parts can be mounted on.
 */
export function PickedFace({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const picked = useApp((s) => s.pickedFace);
  const toast = useApp((s) => s.toast);
  const snapshot = useGeometry(def, picked?.partId === part.id);
  const face = faceFromPick(snapshot, picked, part.id);
  if (!face) return null;
  const port = portFromFace(face, def.ports ?? []);
  // The same place already has a mounting point of this kind: do not stack a second one on it.
  const there = port && def.ports?.find((p) => p.kind === port.kind && p.position.every((n, i) => Math.abs(n - port.position[i]) < 0.01));
  const editable = !!def.solid && def.source === 'project';

  const add = async () => {
    if (!port || !picked || !snapshot || !editable) return;
    const currentTopology = await request<Topology>('solid.topology', { moduleId: def.id, hash: snapshot.hash });
    if (!currentTopology) return;
    const state = useApp.getState();
    const current = state.project?.customModules.find((module) => module.id === def.id);
    const currentPick = state.pickedFace;
    if (
      !current?.solid || !state.project || !state.selection.includes(part.id) ||
      state.project.parts.find((placed) => placed.id === part.id)?.moduleId !== def.id ||
      JSON.stringify(current.solid.features) !== JSON.stringify(def.solid?.features) ||
      currentPick?.partId !== part.id || currentPick.hash !== snapshot.hash || currentPick.face !== picked.face
    ) {
      toast('info', 'The selection changed. Pick the face again before adding a mounting point.');
      return;
    }
    const currentFace = currentTopology.faces[picked.face];
    const mounting = currentFace && portFromFace(currentFace, current.ports ?? []);
    if (!mounting) return;
    if (current.ports?.some((existing) => existing.kind === mounting.kind && existing.position.every((value, index) => Math.abs(value - mounting.position[index]) < 0.01))) return;
    const done = await request('solid.define', {
      module: { ...current, ports: [...(current.ports ?? []), mounting] },
      source: { projectId: state.project.id, revision: state.revision },
    });
    if (done) toast('info', `Mounting point “${mounting.id}” added. Every ${def.name} in the robot has it now.`);
  };

  return (
    <div className="section">
      <div className="section-title">Picked face</div>
      <p className="desc" style={{ margin: '0 0 6px' }}>
        {describeFace(face)}
      </p>
      <div className="insp-sub">
        at {face.center.join(', ')} mm in the part
      </div>
      {there ? (
        <div className="insp-sub" style={{ marginTop: 8 }}>
          Mounting point “{there.id}” is here.
        </div>
      ) : (
        port && editable ? (
          <button className="btn sm" style={{ marginTop: 8 }} title="Add a port here, so other parts can be mounted on this face" onClick={() => void add()}>
            <Plus size={13} /> Make it a mounting point
          </button>
        ) : !editable ? <div className="insp-sub" style={{ marginTop: 8 }}>Use this part's existing mounting points.</div> : null
      )}
    </div>
  );
}
