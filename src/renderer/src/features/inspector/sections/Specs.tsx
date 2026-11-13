import { useMemo } from 'react';
import { boundsSize, geometryBounds } from '@core/geometry';
import type { ModuleDef } from '@core/types';
import { specLabel } from '@/ui/moduleText';

/** The data sheet of a module: its specifications, envelope, mass and standard. */

export function Specs({ def }: { def: ModuleDef }) {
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
