import { Download, PencilRuler, Ruler } from 'lucide-react';
import { useState } from 'react';
import { PROCESS_LABEL, type ManufacturingProcess, type ModuleDef } from '@core/types';
import { request, useApp } from '@/state/store';
import { DrawingDialog, ToleranceRows } from './Drawing';
import '../inspector.css';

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
  const setWorkspace = useApp((s) => s.setWorkspace);
  const [drawing, setDrawing] = useState(false);
  const { desktop, needsDesktop, save, saveOutline } = useMadeFiles(def);
  const sheet = made.process === 'laser-cut' || made.process === 'sheet-metal';
  return (
    <div className="section">
      <div className="section-title">How it is made</div>
      {TILES.some(([id]) => id === made.process) && (
        <div className="proc">
          {TILES.map(([id, label]) => (
            <div key={id} className={`proc-tile ${id === made.process ? 'on' : ''}`}>
              {label}
            </div>
          ))}
        </div>
      )}
      <div className="kv made-facts">
        {(made.process === 'other' || made.process === 'pcb') && (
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
        {def.solid && made.process !== 'pcb' && <ToleranceRows def={def} />}
      </div>
      {made.note && (
        <p className="desc" style={{ margin: '9px 0 0' }}>
          {made.note}
        </p>
      )}
      {made.process === 'pcb' && <button className="btn sm" style={{ marginTop: 10 }} title="Choose the matching control board and review its copper, drills and Manufacture package" onClick={() => setWorkspace('pcb')}><Download size={13} /> Open PCB workspace</button>}
      {def.solid && made.process !== 'pcb' && (
        <div className="row wrap" style={{ marginTop: 10 }}>
          <button className="btn sm" disabled={!desktop} title={needsDesktop ?? 'A mesh for 3D printing'} onClick={() => void save('stl')}>
            <Download size={13} /> STL
          </button>
          <button className="btn sm" disabled={!desktop} title={needsDesktop ?? 'The exact solid, for CNC or another CAD program'} onClick={() => void save('step')}>
            <Download size={13} /> STEP
          </button>
          {sheet && (
            <button className="btn sm" disabled={!desktop} title={needsDesktop ?? 'The outline a laser cuts it by, 1 : 1'} onClick={() => void saveOutline()}>
              <Download size={13} /> DXF
            </button>
          )}
          <button className="btn sm" title="Its manufacturing drawing: views, sizes, holes and tolerances" onClick={() => setDrawing(true)}>
            <Ruler size={13} /> Drawing
          </button>
          {def.parametric && (
            <button className="btn ghost sm" title="Change its numbers in Parts" onClick={() => setWorkspace('mechanical')}>
              <PencilRuler size={13} /> Edit the shape
            </button>
          )}
        </div>
      )}
      {drawing && <DrawingDialog def={def} onClose={() => setDrawing(false)} />}
    </div>
  );
}

/** Saving the files a maker works from: the solid as STL or STEP, and a sheet part's flat outline. Only the desktop window can save. */
export function useMadeFiles(def: ModuleDef) {
  const desktop = useApp((s) => s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const save = async (format: 'step' | 'stl') => {
    const r = await request<{ path?: string }>('solid.export', { moduleId: def.id, format });
    if (r?.path) toast('info', `Saved ${r.path}`);
  };
  const saveOutline = async () => {
    const r = await request<{ path?: string; warning?: string }>('drawing.export', { moduleId: def.id, format: 'outline' });
    if (r?.path) toast('info', r.warning ?? `Saved ${r.path}`);
  };
  return { desktop: !!desktop, needsDesktop: desktop ? undefined : 'Saving a file needs the desktop window', save, saveOutline };
}
