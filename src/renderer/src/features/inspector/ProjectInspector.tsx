import { useEffect, useMemo, useState } from 'react';
import { buildBom, totalMass } from '@core/checks';
import { joints } from '@core/joints';
import { dispatch, useApp, useLookup } from '@/state/store';
import { JointsPanel } from './JointsPanel';
import { Disclosure } from './sections/Disclosure';

/** The robot as a whole, shown when nothing is selected: what it is, how big, and its joints to play with. */
export function ProjectInspector() {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const bom = useMemo(() => buildBom(project, lookup), [project, lookup]);
  const [desc, setDesc] = useState(project.description);
  useEffect(() => setDesc(project.description), [project.description]);
  const mass = totalMass(bom);
  const make = bom.filter((l) => l.sourcing === 'make').reduce((n, l) => n + l.quantity, 0);
  return (
    <>
      <div className="section">
        <div className="insp-title">{project.name}</div>
        <div className="insp-sub">Robot</div>
        <textarea
          className="input"
          style={{ marginTop: 10 }}
          rows={4}
          value={desc}
          placeholder="What is this robot for? Agents read this description too."
          onChange={(e) => setDesc(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          onBlur={() => desc !== project.description && void dispatch({ type: 'project.meta', description: desc })}
        />
        <div className="stats">
          <div>
            <b>{project.parts.length}</b>parts
          </div>
          <div>
            <b>{mass >= 1000 ? `${(mass / 1000).toFixed(2)} kg` : `${mass} g`}</b>mass
          </div>
          <div>
            <b>{joints(project).length}</b>joints
          </div>
        </div>
      </div>
      <JointsPanel />
      <Disclosure title="More about this project" hint="counts">
        <div className="section">
          <div className="kv">
            <span className="k">different parts</span>
            <span className="v">{bom.length}</span>
            <span className="k">parts to make</span>
            <span className="v">{make}</span>
            <span className="k">wires (nets)</span>
            <span className="v">{project.nets.length}</span>
            <span className="k">mates</span>
            <span className="v">{project.mates.length}</span>
            <span className="k">code files</span>
            <span className="v">{project.firmware.length}</span>
          </div>
        </div>
      </Disclosure>
      <div className="section">
        <p className="desc" style={{ margin: 0 }}>
          Click a part to see how it moves and what it is. “Add part” brings in motors, bearings and boards. Everything you can do here an AI agent can do too — and you watch it happen.
        </p>
      </div>
    </>
  );
}
