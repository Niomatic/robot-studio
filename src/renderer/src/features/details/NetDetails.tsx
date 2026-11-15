import { ArrowUpRight, Boxes, Cable, Spline, Trash2, Unlink, Waypoints, Zap } from 'lucide-react';
import type { Net } from '@core/types';
import { showSchematicPart } from '@/features/wiring/showSchematicPart';
import { dispatch, useApp, useLookup } from '@/state/store';
import { AUTO_NET, netColor } from '@/ui/netColor';
import { Block, Stat } from './blocks';
import { DetailsBody, DetailsHead } from './DetailsFrame';
import { NET_KIND_LABEL, netKind } from './detailsModel';

/**
 * One connection (a net): its name — typed over to rename it, on every board and sheet at once —
 * what kind it is, the pins it joins part by part, and how its wires are drawn.
 */
export function NetDetails({ net }: { net: Net }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const partOf = (id: string) => project.parts.find((p) => p.id === id);
  const pinOf = (partId: string, pinId: string) => lookup(partOf(partId)?.moduleId ?? '')?.pins?.find((pin) => pin.id === pinId);
  const kind = netKind(net.nodes.map((node) => pinOf(node.partId, node.pinId)?.kind));
  const parts = [...new Set(net.nodes.map((node) => node.partId))];
  const drawn = !!project.schematicWires?.[net.id];
  const unnamed = AUTO_NET.test(net.name);
  return (
    <>
      <DetailsHead
        icon={kind === 'signal' ? <Waypoints size={19} /> : <Zap size={19} />}
        tint={netColor(net.name)}
        name={net.name}
        onRename={(name) => void dispatch({ type: 'net.rename', net: net.id, name })}
        sub={
          <>
            <span className="path">Connection · {NET_KIND_LABEL[kind]}</span>
            <span className="badge">{net.id}</span>
          </>
        }
      />
      <DetailsBody of={net.id}>
        <div className="dt-stats">
          <Stat icon={<Cable size={12} />} label="Pins" value={net.nodes.length} sub="joined together" />
          <Stat icon={<Boxes size={12} />} label="Parts" value={parts.length} sub={parts.length === 1 ? 'only one so far' : 'on this connection'} />
          <Stat icon={<Zap size={12} />} label="Kind" value={NET_KIND_LABEL[kind]} sub={kind === 'signal' ? 'carries a signal' : 'carries supply current'} />
        </div>

        {unnamed && <p className="dt-lead">It has no name of its own yet. Type one over the title: the firmware's pin constants are then called by it.</p>}

        <Block title="What it joins" right={net.nodes.length}>
          <div className="dt-nodes">
            {parts.map((partId) => (
              <div key={partId} className="dt-node">
                <button className="dt-node-part" title="Show this part on its schematic sheet" onClick={() => showSchematicPart(partId)}>
                  <b>{partOf(partId)?.name ?? partId}</b>
                  <span className="mono">{partId}</span>
                  <ArrowUpRight size={13} />
                </button>
                {net.nodes
                  .filter((node) => node.partId === partId)
                  .map((node) => {
                    const pin = pinOf(node.partId, node.pinId);
                    return (
                      <div key={node.pinId} className="dt-node-pin">
                        <span className={`kind-dot kind-${pin?.kind ?? 'passive'}`} />
                        <span className="mono grow">{pin?.name ?? node.pinId}</span>
                        <span className="k">{pin?.kind.replace('_', ' ') ?? ''}</span>
                        <button className="icon-btn sm" title={`Take ${node.partId}.${node.pinId} off this connection`} onClick={() => void dispatch({ type: 'net.disconnect', pins: [node] })}>
                          <Unlink size={12} />
                        </button>
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        </Block>

        <Block title="On the sheet" right={drawn ? 'drawn by hand' : 'routed automatically'}>
          <p className="dt-note" style={{ marginTop: 0 }}>
            {drawn ? 'Its wires lie where they were dragged. Select it on its sheet and drag a wire to move it.' : 'Its wires are laid by the router. Select it on its sheet and drag a wire to draw it by hand.'}
          </p>
          {drawn && (
            <button className="btn sm" style={{ marginTop: 8 }} title="Route it automatically again, as if nobody had drawn it" onClick={() => void dispatch({ type: 'schematic.wires.set', net: net.id, wires: null })}>
              <Spline size={13} /> Route automatically
            </button>
          )}
        </Block>

        <button className="btn danger block" title="Del" onClick={() => void dispatch({ type: 'net.remove', net: net.id })}>
          <Trash2 size={14} /> Delete this connection
        </button>
      </DetailsBody>
    </>
  );
}
