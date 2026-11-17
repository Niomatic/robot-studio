import { ChevronDown, Layers2, PenTool, Plus, Shield, SquareDashed, Type } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PcbGraphicKind } from '@core/pcbGraphics';
import './pcbZones.css';

interface Props {
  disabled: boolean; canPour: boolean; open: boolean; start(kind: 'pour' | 'keepout'): void; toggle(): void;
  /** The silkscreen and the mask (brief 155): their panel, and what Add draws there. */
  graphicsOpen?: boolean; toggleGraphics?(): void; startGraphic?(kind: PcbGraphicKind, on: 'silk' | 'mask'): void;
}

/** The board's Add menu — regions, then what is printed or opened — with the Zones and Silkscreen panels beside it. */
export function BoardZonesMenu({ disabled, canPour, open, start, toggle, graphicsOpen, toggleGraphics, startGraphic }: Props) {
  const [menu, setMenu] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setMenu(false); };
    window.addEventListener('pointerdown', close); return () => window.removeEventListener('pointerdown', close);
  }, [menu]);
  const graphic = (kind: PcbGraphicKind, on: 'silk' | 'mask' = 'silk') => { setMenu(false); startGraphic?.(kind, on); };
  return <div className="pcb-zones-menu" ref={ref} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setMenu(false); } }}>
    <button className="btn sm" aria-haspopup="menu" aria-expanded={menu} disabled={disabled} onClick={() => setMenu(!menu)}><Plus size={13} />Add<ChevronDown size={11} /></button>
    <button className={'btn sm ' + (open ? 'on' : '')} aria-pressed={open} aria-label="Toggle Zones panel" disabled={disabled} onClick={toggle}><Layers2 size={13} />Zones</button>
    {toggleGraphics && <button className={'btn sm ' + (graphicsOpen ? 'on' : '')} aria-pressed={!!graphicsOpen} aria-label="Toggle Silkscreen and mask panel" title="Silkscreen & solder mask" disabled={disabled} onClick={toggleGraphics}><PenTool size={13} />Silkscreen</button>}
    {menu && <div className="pcb-zones-add-popover" role="menu" aria-label="Add to the PCB"><small>Region</small><button role="menuitem" disabled={disabled || !canPour} title={!canPour ? 'Connect a net on this board first' : undefined} onClick={() => { setMenu(false); start('pour'); }}><Layers2 size={15} /><span><b>Copper pour</b><small>Fill a net with native copper</small></span></button><button role="menuitem" disabled={disabled} onClick={() => { setMenu(false); start('keepout'); }}><Shield size={15} /><span><b>Keepout</b><small>Reserve space on copper layers</small></span></button>
      {startGraphic && <><small>Silkscreen &amp; mask</small><button role="menuitem" disabled={disabled} onClick={() => graphic('text')}><Type size={15} /><span><b>Text</b><small>A marking on the chosen layer</small></span></button><button role="menuitem" disabled={disabled} onClick={() => graphic('line')}><PenTool size={15} /><span><b>Line or shape</b><small>An outline, a polarity mark, a logo</small></span></button><button role="menuitem" disabled={disabled} onClick={() => graphic('rect', 'mask')}><SquareDashed size={15} /><span><b>Mask opening</b><small>Leave copper bare: no mask over it</small></span></button></>}
    </div>}
  </div>;
}
