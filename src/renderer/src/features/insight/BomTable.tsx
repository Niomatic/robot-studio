import { useMemo } from 'react';
import { buildBom, totalMass } from '@core/checks';
import { CATEGORY_LABEL, PROCESS_LABEL } from '@core/types';
import { useApp, useLookup } from '@/state/store';

const SOURCING = { buy: 'Buy — standard parts', make: 'Make — custom parts' } as const;

/** The parts list of the whole robot, or of the sub-assembly the views are opened on: what to buy, what to make. */
export function BomTable() {
  const project = useApp((s) => s.project)!;
  const focus = useApp((s) => s.focusAssembly);
  const lookup = useLookup();
  const select = useApp((s) => s.select);
  const lines = useMemo(() => buildBom(project, lookup, focus), [project, lookup, focus]);
  if (!lines.length) return <div className="bottom-empty">The parts list fills in as you add parts.</div>;
  const scope = project.assemblies.find((a) => a.id === focus)?.name;
  return (
    <table className="table">
      <thead>
        <tr>
          <th className="num">Qty</th>
          <th>Part</th>
          <th>Kind</th>
          <th>How it is made</th>
          <th>Where</th>
          <th className="num">Mass (g)</th>
        </tr>
      </thead>
      {(['buy', 'make'] as const).map((sourcing) => {
        const group = lines.filter((l) => l.sourcing === sourcing);
        if (!group.length) return null;
        return (
          <tbody key={sourcing}>
            <tr className="group">
              <td colSpan={6}>
                {SOURCING[sourcing]} · {group.reduce((n, l) => n + l.quantity, 0)}
              </td>
            </tr>
            {group.map((l) => (
              <tr key={l.moduleId} onClick={() => select(l.refs)} style={{ cursor: 'pointer' }}>
                <td className="num strong">{l.quantity}</td>
                <td className="strong">{l.name}</td>
                <td>{CATEGORY_LABEL[l.category]}</td>
                <td>{l.manufacturing ? `${PROCESS_LABEL[l.manufacturing.process]}${l.manufacturing.material ? ` · ${l.manufacturing.material}` : ''}` : '—'}</td>
                <td className="mono">{l.refs.length > 8 ? `${l.refs.slice(0, 8).join(', ')} … +${l.refs.length - 8}` : l.refs.join(', ')}</td>
                <td className="num">{l.mass_g !== undefined ? Math.round(l.mass_g * l.quantity * 10) / 10 : '—'}</td>
              </tr>
            ))}
          </tbody>
        );
      })}
      <tfoot>
        <tr>
          <td className="num">{lines.reduce((n, l) => n + l.quantity, 0)}</td>
          <td colSpan={4}>Total{scope ? ` — ${scope} only` : ''}</td>
          <td className="num">{totalMass(lines)}</td>
        </tr>
      </tfoot>
    </table>
  );
}
