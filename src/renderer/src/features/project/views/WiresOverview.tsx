import { ArrowRight, Cable } from 'lucide-react';
import { useMemo } from 'react';
import { isRouted } from '@core/routes';
import { wireFacts, wireFrame } from '@core/wires';
import { useApp, useLookup } from '@/state/store';
import { Block, Page, Stats, plural, type OverviewProps } from './blocks';

const metres = (mm: number): string => (mm >= 1000 ? `${(mm / 1000).toFixed(2)} m` : `${Math.round(mm)} mm`);

/** The wires file: what each wire is, where it runs and how long it is — and the wire to buy, as a cut list. */
export function WiresOverview(_: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const rows = useMemo(() => {
    const frame = wireFrame(project, lookup);
    return project.parts.filter(isRouted).map((wire) => ({ wire, facts: wireFacts(project, lookup, wire, frame) }));
  }, [project, lookup]);
  const cut = useMemo(() => {
    const kinds = new Map<string, { pieces: number; mm: number }>();
    for (const { facts } of rows) {
      const kind = kinds.get(facts.kind) ?? { pieces: 0, mm: 0 };
      kind.pieces++;
      kind.mm += facts.length_mm;
      kinds.set(facts.kind, kind);
    }
    return [...kinds].sort((a, b) => b[1].mm - a[1].mm);
  }, [rows]);
  const total = rows.reduce((mm, r) => mm + r.facts.length_mm, 0);
  const short = rows.filter((r) => r.facts.spare_mm < 0).length;
  const show = (id: string) => {
    select([id]);
    setWorkspace('assembly');
  };

  return (
    <Page lead="The wires of the robot. A wire is a kind (its size), a route — the places it starts, is tied down and ends — and a length, given or worked out from the route and the joints it crosses.">
      <Stats
        items={[
          { value: rows.length, label: 'wires' },
          { value: metres(total), label: 'of wire in all' },
          { value: cut.length, label: 'kinds' },
          { value: short, label: 'too short', tone: short ? 'var(--err)' : undefined },
        ]}
      />
      <Block title="Cut list" aside="what to buy">
        {cut.map(([kind, { pieces, mm }]) => (
          <div key={kind} className="pv-row dense">
            <Cable size={14} className="pv-dim" />
            <span className="pv-row-main">
              <b>{kind}</b>
            </span>
            <span className="pv-sub">{plural(pieces, 'piece')}</span>
            <span className="pv-count">{metres(mm)}</span>
          </div>
        ))}
        {!cut.length && <div className="pv-none">No wires yet. An agent lays them with add_wire.</div>}
      </Block>
      {rows.length > 0 && (
        <Block title="Wires" aside="a click shows one in the robot">
          {rows.map(({ wire, facts }) => (
            <button key={wire.id} className="pv-row pv-click" onClick={() => show(wire.id)}>
              <span className="pv-icon tone-wiring">
                <Cable size={14} />
              </span>
              <span className="pv-row-main">
                <b>
                  {wire.name} <span className="pv-dim mono">{wire.id}</span>
                </b>
                <span className="pv-route mono">
                  {facts.from} <ArrowRight size={11} /> {facts.to}
                  {facts.ties > 2 ? ` · tied down ${plural(facts.ties - 2, 'time')}` : ''}
                </span>
              </span>
              <span className="pv-sub">{facts.kind}</span>
              <span className={`pv-count ${facts.spare_mm < 0 ? 'bad' : ''}`} title={facts.spare_mm < 0 ? `${-facts.spare_mm} mm too short` : `${facts.spare_mm} mm to spare over its route`}>
                {Math.round(facts.length_mm)} mm
              </span>
            </button>
          ))}
        </Block>
      )}
    </Page>
  );
}
