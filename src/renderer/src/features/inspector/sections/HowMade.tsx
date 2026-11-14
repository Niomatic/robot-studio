import { Download, PencilRuler } from 'lucide-react';
import { PROCESS_LABEL, type ManufacturingProcess, type ModuleDef } from '@core/types';
import { request, useApp } from '@/state/store';

/** The processes a part can be made by, in the words of the tiles. "Other" has no tile: it is named in the table. */
const TILES: [ManufacturingProcess, string][] = [
  ['3d-print', '3D print'],
  ['cnc', 'CNC'],
  ['laser-cut', 'Laser cut'],
  ['sheet-metal', 'Sheet metal'],
];

/** How a custom part is made: the process, the material, how many — and the files a maker needs. */
export function HowMade({ def }: { def: ModuleDef }) {
  const made = def.manufacturing!;
  const count = useApp((s) => s.project!.parts.filter((p) => p.moduleId === def.id).length);
  const desktop = useApp((s) => s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const save = async (format: 'step' | 'stl') => {
    const r = await request<{ path?: string }>('solid.export', { moduleId: def.id, format });
    if (r?.path) toast('info', `Saved ${r.path}`);
  };
  const needsDesktop = desktop ? undefined : 'Saving a file needs the desktop window';
  return (
    <div className="section">
      <div className="section-title">How it is made</div>
      {made.process !== 'other' && (
        <div className="proc">
          {TILES.map(([id, label]) => (
            <div key={id} className={`proc-tile ${id === made.process ? 'on' : ''}`}>
              {label}
            </div>
          ))}
        </div>
      )}
      <div className="kv">
        {made.process === 'other' && (
          <>
            <span className="k">process</span>
            <span className="v">{PROCESS_LABEL[made.process]}</span>
          </>
        )}
        {made.material && (
          <>
            <span className="k">material</span>
            <span className="v">{made.material}</span>
          </>
        )}
        {made.fill !== undefined && (
          <>
            <span className="k">fill</span>
            <span className="v">{Math.round(made.fill * 100)} %</span>
          </>
        )}
        {def.mass_g !== undefined && (
          <>
            <span className="k">mass, each</span>
            <span className="v">{def.mass_g} g</span>
          </>
        )}
        <span className="k">in the robot</span>
        <span className="v">{count}</span>
      </div>
      {made.note && (
        <p className="desc" style={{ margin: '9px 0 0' }}>
          {made.note}
        </p>
      )}
      {def.solid && (
        <div className="row wrap" style={{ marginTop: 10 }}>
          <button className="btn sm" disabled={!desktop} title={needsDesktop ?? 'A mesh for 3D printing'} onClick={() => void save('stl')}>
            <Download size={13} /> STL
          </button>
          <button className="btn sm" disabled={!desktop} title={needsDesktop ?? 'The exact solid, for CNC or another CAD program'} onClick={() => void save('step')}>
            <Download size={13} /> STEP
          </button>
          {def.parametric && (
            <button className="btn ghost sm" title="Change its numbers in Parts" onClick={() => setWorkspace('mechanical')}>
              <PencilRuler size={13} /> Edit the shape
            </button>
          )}
        </div>
      )}
    </div>
  );
}
