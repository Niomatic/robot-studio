import { Link2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ModuleDef, PartInstance } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { PORT_COLORS } from '@/three/build';
import { NumberField } from '@/ui/NumberField';

/** The mechanical ports of a part, the mates it is in, and a form to mount it onto another part. */

export function Mating({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const ports = def.ports!;
  const others = project.parts.filter((p) => p.id !== part.id && lookup(p.moduleId)?.ports?.length);
  const [myPort, setMyPort] = useState(ports[0].id);
  const [otherId, setOtherId] = useState(others[0]?.id ?? '');
  const otherPorts = lookup(project.parts.find((p) => p.id === otherId)?.moduleId ?? '')?.ports ?? [];
  const [otherPort, setOtherPort] = useState(otherPorts[0]?.id ?? '');
  const [offset, setOffset] = useState(0);
  const [angle, setAngle] = useState(0);
  const [flip, setFlip] = useState(false);

  useEffect(() => {
    setMyPort(ports[0].id);
  }, [part.id, ports]);
  useEffect(() => {
    if (!others.some((o) => o.id === otherId)) setOtherId(others[0]?.id ?? '');
  }, [others, otherId]);
  useEffect(() => {
    if (!otherPorts.some((p) => p.id === otherPort)) setOtherPort(otherPorts[0]?.id ?? '');
  }, [otherPorts, otherPort]);

  const mates = project.mates.filter((m) => m.a.partId === part.id || m.b.partId === part.id);

  return (
    <div className="section">
      <div className="section-title">Mechanical ports</div>
      {ports.map((p) => (
        <div className="pin-row" key={p.id} title={p.note} style={{ gridTemplateColumns: '9px minmax(0,1fr) auto' }}>
          <span className="kind-dot" style={{ background: PORT_COLORS[p.kind] }} />
          <span className="pid">{p.id}</span>
          <span className="muted mono">
            {p.kind}
            {p.diameter !== undefined ? ` Ø${p.diameter}` : ''}
          </span>
        </div>
      ))}

      {mates.length > 0 && (
        <div style={{ marginTop: 10 }}>
          {mates.map((m) => (
            <div className="row small" key={m.id} style={{ padding: '2px 0' }}>
              <Link2 size={12} className="muted" />
              <span className="mono grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {m.b.partId}.{m.b.portId} → {m.a.partId}.{m.a.portId}
                {m.offset ? ` +${m.offset}` : ''}
              </span>
              <button className="icon-btn sm" title="Remove mate (parts stay in place)" onClick={() => void dispatch({ type: 'mate.remove', id: m.id })}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      {others.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="small muted" style={{ marginBottom: 6 }}>
            Attach {part.id} onto another part
          </div>
          <div className="field">
            <label>This port</label>
            <select className="input" value={myPort} onChange={(e) => setMyPort(e.target.value)}>
              {ports.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} ({p.kind})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Onto</label>
            <div className="row">
              <select className="input" value={otherId} onChange={(e) => setOtherId(e.target.value)}>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id}
                  </option>
                ))}
              </select>
              <select className="input" value={otherPort} onChange={(e) => setOtherPort(e.target.value)}>
                {otherPorts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label>Offset / angle</label>
            <div className="row">
              <NumberField value={offset} onCommit={setOffset} title="Offset along the axis, mm" />
              <NumberField value={angle} step={15} onCommit={setAngle} title="Rotation about the axis, degrees" />
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
            <label className="check">
              <input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} /> Flip
            </label>
            <button
              className="btn primary sm"
              disabled={!otherId || !otherPort}
              onClick={() => void dispatch({ type: 'mate.create', a: { partId: otherId, portId: otherPort }, b: { partId: part.id, portId: myPort }, offset, angle, flip })}
            >
              <Link2 size={13} /> Mate
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
