import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DrawingData } from '@core/drawing/sheet';
import { TOLERANCE_CLASSES, TOLERANCE_CLASS_LABEL } from '@core/drawing/tolerance';
import type { ModuleDef, Projection, ToleranceClass } from '@core/types';
import { dispatch, request, useApp } from '@/state/store';
import '../inspector.css';

/** How exact a made part has to be, as rows of the card's table: its general class (to choose) and what carries a tolerance of its own. */
export function ToleranceRows({ def }: { def: ModuleDef }) {
  const made = def.manufacturing!;
  // Only a part of this project can be changed; a library part shows what it carries.
  const own = useApp((s) => s.project!.customModules.some((m) => m.id === def.id));
  const features = made.tolerances ?? [];
  return (
    <>
      <span className="k">tolerance</span>
      <select
        className="input"
        disabled={!own}
        value={made.tolerance ?? ''}
        title="The general tolerance of every size that states none of its own (ISO 2768-1)"
        onChange={(e) => void dispatch({ type: 'module.tolerances', id: def.id, tolerance: (e.target.value || null) as ToleranceClass | null })}
      >
        <option value="">Not set</option>
        {TOLERANCE_CLASSES.map((c) => (
          <option key={c} value={c}>
            ISO 2768-{c} · {TOLERANCE_CLASS_LABEL[c]}
          </option>
        ))}
      </select>
      {features.length > 0 && (
        <>
          <span className="k">own tolerances</span>
          <span className="v" title={features.map((t) => `${t.feature} Ø${t.diameter} ${t.fit ?? (t.limits ? `${t.limits[0]} / ${t.limits[1]}` : '')}`).join('\n')}>
            {features.map((t) => `Ø${t.diameter}${t.fit ? ` ${t.fit}` : ''}`).join(', ')}
          </span>
        </>
      )}
      {(made.ra_um !== undefined || made.finish) && (
        <>
          <span className="k">surface</span>
          <span className="v">{[made.ra_um !== undefined ? `Ra ${made.ra_um}` : '', made.finish ?? ''].filter(Boolean).join(' · ')}</span>
        </>
      )}
    </>
  );
}

const FORMATS = [
  ['pdf', 'PDF', 'To print, or to send to a workshop'],
  ['svg', 'SVG', 'A picture of the sheet'],
  ['dxf', 'DXF', 'The sheet for a CAD program'],
] as const;

/** The manufacturing drawing of a made part: the sheet to look at, and to save. */
export function DrawingDialog({ def, onClose }: { def: ModuleDef; onClose: () => void }) {
  const desktop = useApp((s) => s.info?.desktop);
  const projection = useApp((s) => s.project!.projection ?? 'first');
  const toast = useApp((s) => s.toast);
  const [drawn, setDrawn] = useState<{ svg: string; data: DrawingData } | null>(null);

  // Drawn again whenever the part or the projection changes — an agent may be editing it while the sheet is open.
  useEffect(() => {
    let current = true;
    void request<{ svg: string; data: DrawingData }>('drawing.sheet', { moduleId: def.id }).then((r) => {
      if (current && r) setDrawn(r);
    });
    return () => {
      current = false;
    };
  }, [def, projection]);

  // Escape closes the sheet, and no key reaches the robot behind it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const save = async (format: string) => {
    const r = await request<{ path?: string; warning?: string }>('drawing.export', { moduleId: def.id, format });
    if (r?.path) toast('info', `Saved ${r.path}`);
  };
  const needsDesktop = desktop ? undefined : 'Saving a file needs the desktop window';

  // The card it is opened from floats in a layer of its own; the sheet belongs over the whole window.
  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div className="dialog sheet-dialog" role="dialog" aria-label={`Drawing of ${def.name}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <h2>Drawing · {def.name}</h2>
          {drawn && <span className="sheet-scale">{drawn.data.sheet} · {drawn.data.scale}</span>}
          <span className="grow" />
          <div className="seg" title="How the views are laid out, for every drawing of this project">
            {(['first', 'third'] as Projection[]).map((p) => (
              <button key={p} className={projection === p ? 'on' : ''} onClick={() => void dispatch({ type: 'project.meta', projection: p })}>
                {p === 'first' ? 'First angle' : 'Third angle'}
              </button>
            ))}
          </div>
          {FORMATS.map(([format, label, what]) => (
            <button key={format} className="btn sm" disabled={!desktop} title={needsDesktop ?? what} onClick={() => void save(format)}>
              <Download size={13} /> {label}
            </button>
          ))}
          <button className="icon-btn" title="Close (Esc)" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        {/* The sheet is written by the studio's own server from numbers and escaped text. */}
        {drawn ? <div className="sheet-view" dangerouslySetInnerHTML={{ __html: drawn.svg }} /> : <div className="sheet-view waiting">Drawing the part…</div>}
        {drawn && drawn.data.warnings.length > 0 && (
          <ul className="sheet-warnings">
            {drawn.data.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </div>
    </div>,
    document.body,
  );
}
