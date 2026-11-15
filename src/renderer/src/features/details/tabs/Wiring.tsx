import type { ModuleDef, PartInstance } from '@core/types';
import { Pins } from '@/features/inspector/sections/Pins';
import { WiredTo } from '@/features/inspector/sections/WiredTo';
import { useApp } from '@/state/store';
import { netColor } from '@/ui/netColor';
import { Block } from '../blocks';

/** The pins of a part with the net each is on, and how many are wired. */
export function usePins(part: PartInstance, def: ModuleDef) {
  const nets = useApp((s) => s.project!.nets);
  const pins = (def.pins ?? []).map((pin) => ({ pin, net: nets.find((n) => n.nodes.some((node) => node.partId === part.id && node.pinId === pin.id)) }));
  return { pins, wired: pins.filter((p) => p.net).length };
}

/** The pins as one strip: each in the colour of the net it is on, grey when it is free. */
export function PinStrip({ pins }: { pins: ReturnType<typeof usePins>['pins'] }) {
  return (
    <div className="dt-pinstrip">
      {pins.map(({ pin, net }) => (
        <i key={pin.id} className={net ? 'on' : ''} style={net ? { background: netColor(net.name) } : undefined} title={net ? `${pin.name} — ${net.name}` : `${pin.name} — not wired`} />
      ))}
    </div>
  );
}

/**
 * The electrical side of a part: its pins as one strip, then what it is wired to, and every
 * pin with its net.
 */
export function Wiring({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const { pins, wired } = usePins(part, def);
  return (
    <>
      <Block title="Pins" right={`${wired} of ${pins.length} wired`}>
        <PinStrip pins={pins} />
      </Block>
      <WiredTo part={part} def={def} />
      <Pins part={part} def={def} />
    </>
  );
}
