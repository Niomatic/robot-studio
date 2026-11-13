import { Plus } from 'lucide-react';
import { describeFace, portFromFace } from '@core/facePort';
import type { ModuleDef, PartInstance } from '@core/types';
import { request, useApp } from '@/state/store';
import { useTopology } from '@/three/topology';

/**
 * The face that was picked on this part in the 3D view: what it is, where it is, and the
 * way to turn it into a mounting point — a port other parts can be mounted on.
 */
export function PickedFace({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const picked = useApp((s) => s.pickedFace);
  const toast = useApp((s) => s.toast);
  const topology = useTopology(def.id, def.solid?.derived?.hash);
  const face = picked?.partId === part.id ? topology?.faces[picked.face] : undefined;
  if (!face) return null;
  const port = portFromFace(face, def.ports ?? []);
  // The same place already has a mounting point of this kind: do not stack a second one on it.
  const there = port && def.ports?.find((p) => p.kind === port.kind && p.position.every((n, i) => Math.abs(n - port.position[i]) < 0.01));

  const add = async () => {
    if (!port) return;
    const done = await request('solid.define', { module: { ...def, ports: [...(def.ports ?? []), port] } });
    if (done) toast('info', `Mounting point “${port.id}” added. Every ${def.name} in the robot has it now.`);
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
        port && (
          <button className="btn sm" style={{ marginTop: 8 }} title="Add a port here, so other parts can be mounted on this face" onClick={() => void add()}>
            <Plus size={13} /> Make it a mounting point
          </button>
        )
      )}
    </div>
  );
}
