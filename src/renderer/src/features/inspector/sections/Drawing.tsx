import { TOLERANCE_CLASSES, TOLERANCE_CLASS_LABEL } from '@core/drawing/tolerance';
import type { ModuleDef, ToleranceClass } from '@core/types';
import { dispatch, useApp } from '@/state/store';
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
