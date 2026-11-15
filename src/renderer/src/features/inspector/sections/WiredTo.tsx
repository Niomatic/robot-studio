import type { ModuleDef, PartInstance } from '@core/types';
import { useApp } from '@/state/store';
import { netColor } from '@/ui/netColor';
import { showSchematicPart } from '@/features/wiring/showSchematicPart';
import '../inspector.css';

const SHOWN = 8;

/** What a part is wired to, connection by connection, and the way to the schematic. */
export function WiredTo({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const nameOf = (id: string) => project.parts.find((p) => p.id === id)?.name ?? id;
  const rows = project.nets
    .filter((net) => net.nodes.some((n) => n.partId === part.id))
    .map((net) => ({ net, others: [...new Set(net.nodes.filter((n) => n.partId !== part.id).map((n) => n.partId))] }));
  return (
    <div className="section">
      <div className="section-title">
        Wired to
        <a className="link right" onClick={() => showSchematicPart(part.id)}>
          Open schematic
        </a>
      </div>
      {rows.length === 0 ? (
        <p className="desc" style={{ margin: 0 }}>
          None of its {def.pins!.length} pins is wired yet.
        </p>
      ) : (
        rows.slice(0, SHOWN).map(({ net, others }) => (
          <div key={net.id} className="wire-row" title={others.map(nameOf).join(', ')}>
            <span className="net-dot" style={{ background: netColor(net.name) }} />
            <b>{net.name}</b>
            <span>{others.length === 0 ? 'nothing else yet' : others.length <= 2 ? others.map(nameOf).join(', ') : `${nameOf(others[0])} and ${others.length - 1} more`}</span>
          </div>
        ))
      )}
      {rows.length > SHOWN && <div className="muted small">and {rows.length - SHOWN} more connections</div>}
    </div>
  );
}
