import { Copy, Link2, Lock, LockOpen, Plus, Trash2, Unlink, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { buildBom, totalMass } from '@core/checks';
import { holderOf } from '@core/constraints';
import { boundsSize, geometryBounds } from '@core/geometry';
import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleDef, type Net, type PartInstance, type Vec3 } from '@core/types';
import { dispatch, useApp, useIssues, useLookup } from '../store';
import { AssemblyInspector, assemblyLabel } from './AssemblyInspector';
import { JointsPanel } from './JointsPanel';
import { addModule } from './Library';
import { AUTO_NET, CategoryIcon, NumberField, TextField, netColor, specLabel } from './common';
import { PORT_COLORS } from '../three/build';

function Specs({ def }: { def: ModuleDef }) {
  const size = useMemo(() => boundsSize(geometryBounds(def.geometry)).map((n) => Math.round(n * 10) / 10), [def]);
  return (
    <div className="section">
      <div className="section-title">Specifications</div>
      <div className="kv">
        {Object.entries(def.specs).map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <span className="k">{specLabel(k)}</span>
            <span className="v">{String(v)}</span>
          </div>
        ))}
        <span className="k">envelope (mm)</span>
        <span className="v">{size.join(' × ')}</span>
        {def.mass_g !== undefined && (
          <>
            <span className="k">mass (g)</span>
            <span className="v">{def.mass_g}</span>
          </>
        )}
        {def.standard && (
          <>
            <span className="k">standard</span>
            <span className="v">{def.standard}</span>
          </>
        )}
      </div>
    </div>
  );
}

function ModuleHeader({ def }: { def: ModuleDef }) {
  return (
    <>
      <div className="row" style={{ marginTop: 8, gap: 6 }}>
        <span className="badge">
          <CategoryIcon category={def.category} size={12} />
          &nbsp;{CATEGORY_LABEL[def.category]}
        </span>
        <span className="badge">{def.domain}</span>
        {def.manufacturing ? (
          <span className="badge agent" title={def.manufacturing.note ?? 'A custom part that has to be made'}>
            Make · {PROCESS_LABEL[def.manufacturing.process]}
            {def.manufacturing.material ? ` · ${def.manufacturing.material}` : ''}
          </span>
        ) : (
          <span className="badge" title="A standard part that is bought">
            Buy
          </span>
        )}
      </div>
      {def.description && (
        <p className="desc" style={{ margin: '9px 0 0' }}>
          {def.description}
        </p>
      )}
    </>
  );
}

function Transform({ part }: { part: PartInstance }) {
  // A part mounted on another is held there: its place follows from the mate, so it is shown but not typed in.
  const hold = useApp((s) => holderOf(s.project!, part.id));
  const set = (key: 'position' | 'rotation', i: number, v: number) => {
    const next = [...part[key]] as Vec3;
    next[i] = v;
    void dispatch({ type: 'part.update', id: part.id, patch: { [key]: next } });
  };
  return (
    <div className="section">
      <div className="section-title">
        Transform
        <button
          className="icon-btn sm right"
          title={part.locked ? 'Unlock' : 'Lock (hide the gizmo)'}
          onClick={() => void dispatch({ type: 'part.update', id: part.id, patch: { locked: !part.locked } })}
        >
          {part.locked ? <Lock size={13} /> : <LockOpen size={13} />}
        </button>
      </div>
      {(['position', 'rotation'] as const).map((key) => (
        <div className="field" key={key}>
          <label>{key === 'position' ? 'Position mm' : 'Rotation °'}</label>
          <div className="xyz">
            {['X', 'Y', 'Z'].map((axis, i) => (
              <div className="axis" key={axis}>
                <span>{axis}</span>
                <NumberField value={part[key][i]} step={key === 'position' ? 1 : 15} disabled={part.locked || !!hold} onCommit={(v) => set(key, i, v)} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {hold && (
        <p className="desc" style={{ margin: '6px 0 0' }}>
          {hold.joint ? `Moves with joint ${hold.joint.name}: drag its ring in the 3D view.` : `Fixed to ${hold.a.partId}: it moves with what it is mounted on.`}
        </p>
      )}
    </div>
  );
}

function Pins({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const nets = useApp((s) => s.project!.nets);
  const netOf = (pinId: string): Net | undefined => nets.find((n) => n.nodes.some((nd) => nd.partId === part.id && nd.pinId === pinId));
  const wired = def.pins!.filter((p) => netOf(p.id)).length;
  return (
    <div className="section">
      <div className="section-title">
        Pins
        <span className="right muted">
          {wired}/{def.pins!.length} wired
        </span>
      </div>
      {def.pins!.map((pin) => {
        const net = netOf(pin.id);
        const meta = [pin.kind.replace('_', ' '), pin.voltage !== undefined ? `${pin.voltage} V` : '', pin.vmin !== undefined ? `${pin.vmin}–${pin.vmax} V` : '', ...(pin.functions ?? [])].filter(Boolean).join(' · ');
        return (
          <div className="pin-row" key={pin.id} title={meta}>
            <span className={`kind-dot kind-${pin.kind}`} />
            <span className="pid">{pin.name}</span>
            <span className={`net ${net ? '' : 'none'}`} style={net ? { color: netColor(net.name) } : undefined}>
              {net ? net.name : '—'}
            </span>
            {net ? (
              <button className="icon-btn sm" title={`Disconnect ${part.id}.${pin.id}`} onClick={() => void dispatch({ type: 'net.disconnect', pins: [{ partId: part.id, pinId: pin.id }] })}>
                <Unlink size={12} />
              </button>
            ) : (
              <span />
            )}
          </div>
        );
      })}
    </div>
  );
}

function Mating({ part, def }: { part: PartInstance; def: ModuleDef }) {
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

/** Which sub-assembly a part lives in; shown only once the robot has sub-assemblies. */
function BelongsTo({ part }: { part: PartInstance }) {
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

function PartInspector({ part, def }: { part: PartInstance; def: ModuleDef }) {
  return (
    <>
      <div className="section">
        <div className="row" style={{ marginBottom: 8 }}>
          <span className="badge accent">{part.id}</span>
          <span className="grow" />
          <button className="icon-btn sm" title="Duplicate (Ctrl+D)" onClick={() => void dispatch({ type: 'part.duplicate', id: part.id })}>
            <Copy size={13} />
          </button>
          <button className="icon-btn sm" title="Delete (Del)" onClick={() => void dispatch({ type: 'part.remove', ids: [part.id] })}>
            <Trash2 size={13} />
          </button>
        </div>
        <TextField value={part.name} onCommit={(name) => void dispatch({ type: 'part.update', id: part.id, patch: { name } })} />
        <div className="insp-sub" style={{ marginTop: 6 }}>
          {def.name}
        </div>
        <ModuleHeader def={def} />
        <BelongsTo part={part} />
      </div>
      <Transform part={part} />
      {def.ports?.length ? <Mating part={part} def={def} /> : null}
      {def.pins?.length ? <Pins part={part} def={def} /> : null}
      <Specs def={def} />
    </>
  );
}

function ModuleInspector({ def }: { def: ModuleDef }) {
  const custom = def.source === 'project';
  return (
    <>
      <div className="section">
        <div className="insp-title">{def.name}</div>
        <div className="insp-sub mono">{def.id}</div>
        <ModuleHeader def={def} />
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary grow" onClick={() => void addModule(def.id)}>
            <Plus size={14} /> Add to project
          </button>
          {custom && (
            <button className="btn danger" title="Remove this custom module from the project" onClick={() => void dispatch({ type: 'module.remove', id: def.id })}>
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
      {def.pins?.length ? (
        <div className="section">
          <div className="section-title">
            Pins <span className="right muted">{def.pins.length}</span>
          </div>
          <div className="row wrap" style={{ gap: 4 }}>
            {def.pins.map((p) => (
              <span key={p.id} className="badge" title={`${p.kind}${p.functions ? ` · ${p.functions.join(', ')}` : ''}`}>
                <span className={`kind-dot kind-${p.kind}`} style={{ marginRight: 5 }} />
                {p.name}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {def.ports?.length ? (
        <div className="section">
          <div className="section-title">
            Mechanical ports <span className="right muted">{def.ports.length}</span>
          </div>
          {def.ports.map((p) => (
            <div className="pin-row" key={p.id} title={p.note} style={{ gridTemplateColumns: '9px minmax(0,1fr) auto' }}>
              <span className="kind-dot" style={{ background: PORT_COLORS[p.kind] }} />
              <span className="pid">{p.id}</span>
              <span className="muted mono">
                {p.kind}
                {p.diameter !== undefined ? ` Ø${p.diameter}` : ''}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <Specs def={def} />
    </>
  );
}

function NetInspector({ net }: { net: Net }) {
  return (
    <div className="section">
      <div className="row" style={{ marginBottom: 8 }}>
        <span className="badge" style={{ color: netColor(net.name) }}>
          NET
        </span>
        <span className="grow" />
        <button className="icon-btn sm" title="Delete net (Del)" onClick={() => void dispatch({ type: 'net.remove', net: net.id })}>
          <Trash2 size={13} />
        </button>
      </div>
      <TextField value={net.name} onCommit={(name) => void dispatch({ type: 'net.rename', net: net.id, name })} />
      {AUTO_NET.test(net.name) && <div className="small muted" style={{ marginTop: 6 }}>Give the net a name and firmware constants will use it.</div>}
      <div className="section-title" style={{ marginTop: 14 }}>
        Connected pins <span className="right muted">{net.nodes.length}</span>
      </div>
      {net.nodes.map((nd) => (
        <div className="row small" key={`${nd.partId}.${nd.pinId}`} style={{ padding: '2px 0' }}>
          <span className="mono grow">
            {nd.partId}.{nd.pinId}
          </span>
          <button className="icon-btn sm" title="Disconnect" onClick={() => void dispatch({ type: 'net.disconnect', pins: [nd] })}>
            <Unlink size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}

function ProjectInspector() {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const bom = useMemo(() => buildBom(project, lookup), [project, lookup]);
  const issues = useIssues();
  const [desc, setDesc] = useState(project.description);
  useEffect(() => setDesc(project.description), [project.description]);
  const count = (sev: string) => issues.filter((i) => i.severity === sev).length;
  return (
    <>
      <div className="section">
        <div className="insp-title">{project.name}</div>
        <div className="insp-sub">Project</div>
        <textarea
          className="input"
          style={{ marginTop: 10 }}
          rows={3}
          value={desc}
          placeholder="What is this robot for? Agents read this description too."
          onChange={(e) => setDesc(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          onBlur={() => desc !== project.description && void dispatch({ type: 'project.meta', description: desc })}
        />
      </div>
      <div className="section">
        <div className="section-title">Summary</div>
        <div className="kv">
          <span className="k">parts</span>
          <span className="v">{project.parts.length}</span>
          <span className="k">unique modules</span>
          <span className="v">{bom.length}</span>
          <span className="k">nets</span>
          <span className="v">{project.nets.length}</span>
          <span className="k">mates</span>
          <span className="v">{project.mates.length}</span>
          <span className="k">firmware files</span>
          <span className="v">{project.firmware.length}</span>
          <span className="k">custom modules</span>
          <span className="v">{project.customModules.length}</span>
          <span className="k">estimated mass (g)</span>
          <span className="v">{totalMass(bom)}</span>
          <span className="k">errors / warnings</span>
          <span className="v">
            {count('error')} / {count('warning')}
          </span>
        </div>
      </div>
      <JointsPanel />
      <div className="section">
        <div className="section-title">Tips</div>
        <p className="desc" style={{ margin: 0 }}>
          Click a library module to read its datasheet values; double-click to place it. Select a part to move it, wire its pins or mate its ports. Every action here is also an MCP tool, so an agent can do the same work.
        </p>
      </div>
    </>
  );
}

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
