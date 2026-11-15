import { RotateCcw, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { RoutedPart } from '@core/routes';
import type { ModuleDef } from '@core/types';
import { isWireKind, wireFacts } from '@core/wires';
import { dispatch, request, useApp, useIssues, useLookup } from '@/state/store';
import { NumberField } from '@/ui/NumberField';
import '../inspector.css';

/**
 * A wire (brief 58): what it is — its kind, chosen among the standard sizes — how long it
 * is, and where it runs. When it runs into a solid or is too short, that is said here with
 * what mends it.
 */
export function Wire({ part, def }: { part: RoutedPart; def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const catalog = useApp((s) => s.catalog);
  const toast = useApp((s) => s.toast);
  const lookup = useLookup();
  const issues = useIssues();
  const [busy, setBusy] = useState(false);
  const facts = useMemo(() => wireFacts(project, lookup, part), [project, lookup, part]);
  // The kinds there are, family by family: the sizes of one family stand together.
  const families = useMemo(() => {
    const kinds = [...project.customModules, ...catalog].filter(isWireKind);
    const names = [...new Set(kinds.map((k) => k.subcategory ?? 'Other'))];
    return names.map((name) => ({ name, kinds: kinds.filter((k) => (k.subcategory ?? 'Other') === name) }));
  }, [project.customModules, catalog]);

  const mine = issues.filter((i) => i.parts?.[0] === part.id);
  const clashes = mine.filter((i) => i.code === 'wire.through');
  const short = mine.find((i) => i.code === 'wire.short');
  const tight = facts.allowed_bend_mm !== null && facts.tightest_bend_mm !== null && facts.tightest_bend_mm < facts.allowed_bend_mm - 0.05;
  const nameOf = (id: string) => project.parts.find((p) => p.id === id.split('.')[0])?.name ?? id;

  const settle = async () => {
    setBusy(true);
    const done = await request<{ added: number; moved: number; left: unknown[] }[]>('wires.settle', { ids: [part.id] });
    setBusy(false);
    const result = done?.[0];
    if (!result) toast('info', `The route of ${part.name} is clear already: give the wire more length, or tie it down where it should run.`);
    else if (result.left.length) toast('info', `${part.name} still runs into ${result.left.length} place${result.left.length > 1 ? 's' : ''}: it needs to be laid again, not just nudged.`);
    else toast('info', `${part.name} is clear: tied down at ${result.added + result.moved} more place${result.added + result.moved > 1 ? 's' : ''}.`);
  };

  return (
    <div className="section">
      <div className="section-title">
        Wire <span className="right">Ø {facts.diameter_mm} mm</span>
      </div>
      <div className="kv wire-facts">
        <span className="k">kind</span>
        <select className="input" value={def.id} title="Another standard size, or another kind of wire. Its route stays." onChange={(e) => void dispatch({ type: 'wire.set', id: part.id, kind: e.target.value })}>
          {families.map((family) => (
            <optgroup key={family.name} label={family.name}>
              {family.kinds.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {kind.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span className="k">length</span>
        <span className="length">
          <NumberField value={facts.length_mm} min={1} step={5} onCommit={(length) => void dispatch({ type: 'wire.set', id: part.id, length })} title="How long the wire is, mm" />
          {facts.own_length ? (
            <button className="btn sm" title={`Back to what its route needs: ${facts.route_mm} mm, and a little to spare across joints`} onClick={() => void dispatch({ type: 'wire.set', id: part.id, length: null })}>
              <RotateCcw size={13} /> Auto
            </button>
          ) : (
            <span className="insp-sub">follows its route</span>
          )}
        </span>
        <span className="k">route needs</span>
        <span className="v" style={facts.spare_mm < 0 ? { color: 'var(--err)' } : undefined}>
          {facts.route_mm} mm · {facts.spare_mm < 0 ? `${-facts.spare_mm} mm short` : `${facts.spare_mm} mm to spare`}
        </span>
        <span className="k">from</span>
        <span className="v" title={nameOf(facts.from)}>
          {facts.from}
        </span>
        <span className="k">to</span>
        <span className="v" title={nameOf(facts.to)}>
          {facts.to}
        </span>
        <span className="k">tied down at</span>
        <span className="v">{facts.ties} places</span>
        <span className="k">tightest corner</span>
        <span className="v" style={tight ? { color: 'var(--warn)' } : undefined}>
          {facts.tightest_bend_mm === null ? 'none' : `${facts.tightest_bend_mm} mm`}
          {facts.allowed_bend_mm !== null ? ` · may bend to ${facts.allowed_bend_mm} mm` : ''}
        </span>
      </div>
      {short && (
        <p className="desc" style={{ margin: '8px 0 0', color: 'var(--err)' }}>
          {short.message.replace(`${part.name} (${part.id}) `, 'It ')}
        </p>
      )}
      {clashes.length > 0 ? (
        <>
          <p className="desc" style={{ margin: '8px 0', color: 'var(--err)' }}>
            It runs into {clashes.map((i) => nameOf(i.parts![1])).filter((n, k, all) => all.indexOf(n) === k).join(', ')}. A wire cannot pass through a solid.
          </p>
          <button className="btn block" disabled={busy} onClick={() => void settle()} title="Ties the wire down just outside each solid its route runs through, until it is clear or nothing more helps. One undo step.">
            <Wand2 size={14} /> {busy ? 'Moving it clear…' : 'Move it clear'}
          </button>
        </>
      ) : (
        !short && (
          <p className="desc" style={{ margin: '8px 0 0' }}>
            It is held where it is tied down and finds its own shape in between: it hangs where it is slack and lies against the parts. Its route is laid by the agent.
          </p>
        )
      )}
    </div>
  );
}
