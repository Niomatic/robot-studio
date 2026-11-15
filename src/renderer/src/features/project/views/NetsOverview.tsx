import type { Net } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { AUTO_NET, netColor } from '@/ui/netColor';
import { Block, Page, Stats, plural, type OverviewProps } from './blocks';

const SHOWN_PINS = 10;
type Kind = 'power' | 'ground' | 'signal';
const COLOR = { power: 'var(--net-power)', ground: 'var(--net-ground)' };

/** A net as a line: its colour, its name, how many pins it joins and which. A click shows it in the schematic. */
function NetRow({ net, kind, onShow }: { net: Net; kind: Kind; onShow(): void }) {
  const color = kind === 'signal' ? netColor(net.name) : COLOR[kind];
  return (
    <button className="pv-row pv-click" onClick={onShow}>
      <span className="pv-dot" style={{ background: color }} />
      <span className="pv-row-main">
        <b className="mono">{AUTO_NET.test(net.name) ? `${net.name} (unnamed)` : net.name}</b>
        <span className="pv-pins mono">
          {net.nodes.slice(0, SHOWN_PINS).map((n) => `${n.partId}.${n.pinId}`).join('  ')}
          {net.nodes.length > SHOWN_PINS ? `  +${net.nodes.length - SHOWN_PINS}` : ''}
        </span>
      </span>
      <span className="pv-count">{plural(net.nodes.length, 'pin')}</span>
    </button>
  );
}

/** The netlist: what is connected to what — the supplies and ground first, then every signal. */
export function NetsOverview(_: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const selectNet = useApp((s) => s.selectNet);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const lookup = useLookup();
  // What a net is, by the pins on it: a ground pin makes it ground, a supply pin a supply.
  const kind = (net: Net): Kind => {
    const kinds = net.nodes.map((node) => {
      const part = project.parts.find((p) => p.id === node.partId);
      return part && lookup(part.moduleId)?.pins?.find((pin) => pin.id === node.pinId)?.kind;
    });
    return kinds.includes('ground') ? 'ground' : kinds.some((k) => k === 'power_in' || k === 'power_out') ? 'power' : 'signal';
  };
  const supplies = project.nets.filter((n) => kind(n) !== 'signal');
  const signals = project.nets.filter((n) => kind(n) === 'signal');
  const show = (net: Net) => {
    selectNet(net.id);
    setWorkspace('schematic');
  };

  return (
    <Page lead="What is connected to what. A net is one electrical connection: every pin on it is joined to every other, on whichever board or device it sits.">
      <Stats
        items={[
          { value: project.nets.length, label: 'nets' },
          { value: supplies.filter((n) => kind(n) === 'power').length, label: 'supplies', tone: 'var(--net-power)' },
          { value: supplies.filter((n) => kind(n) === 'ground').length, label: 'ground', tone: 'var(--net-ground)' },
          { value: signals.length, label: 'signals', tone: 'var(--net-signal)' },
          { value: project.nets.reduce((n, net) => n + net.nodes.length, 0), label: 'pins joined' },
        ]}
      />
      {supplies.length > 0 && (
        <Block title="Supplies and ground" aside="a click shows a net in the schematic">
          {supplies.map((net) => (
            <NetRow key={net.id} net={net} kind={kind(net)} onShow={() => show(net)} />
          ))}
        </Block>
      )}
      <Block title="Signals">
        {signals.map((net) => (
          <NetRow key={net.id} net={net} kind={kind(net)} onShow={() => show(net)} />
        ))}
        {!signals.length && <div className="pv-none">No signals yet. An agent wires pins with connect_pins.</div>}
      </Block>
    </Page>
  );
}
