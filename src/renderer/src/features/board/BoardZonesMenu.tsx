import { ChevronDown, Layers2, Plus, Shield } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import './pcbZones.css';

export function BoardZonesMenu({ disabled, canPour, open, start, toggle }: { disabled: boolean; canPour: boolean; open: boolean; start(kind: 'pour' | 'keepout'): void; toggle(): void }) {
  const [menu, setMenu] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setMenu(false); };
    window.addEventListener('pointerdown', close); return () => window.removeEventListener('pointerdown', close);
  }, [menu]);
  return <div className="pcb-zones-menu" ref={ref} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setMenu(false); } }}>
    <button className="btn sm" aria-haspopup="menu" aria-expanded={menu} disabled={disabled} onClick={() => setMenu(!menu)}><Plus size={13} />Add<ChevronDown size={11} /></button>
    <button className={'btn sm ' + (open ? 'on' : '')} aria-pressed={open} aria-label="Toggle Zones panel" disabled={disabled} onClick={toggle}><Layers2 size={13} />Zones</button>
    {menu && <div className="pcb-zones-add-popover" role="menu" aria-label="Add PCB region"><small>Region</small><button role="menuitem" disabled={disabled || !canPour} title={!canPour ? 'Connect a net on this board first' : undefined} onClick={() => { setMenu(false); start('pour'); }}><Layers2 size={15} /><span><b>Copper pour</b><small>Fill a net with native copper</small></span></button><button role="menuitem" disabled={disabled} onClick={() => { setMenu(false); start('keepout'); }}><Shield size={15} /><span><b>Keepout</b><small>Reserve space on copper layers</small></span></button></div>}
  </div>;
}
