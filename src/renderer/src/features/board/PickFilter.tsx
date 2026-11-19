import { Filter } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PCB_PICK_KINDS, type PcbPickKind } from '@core/pcbView';
import './pickFilter.css';

/** What each kind is, in a person's words: what a click on it does. */
const KINDS: Record<PcbPickKind, { label: string; detail: string }> = {
  components: { label: 'Components', detail: 'Their area picks and drags them' },
  tracks: { label: 'Tracks', detail: 'Picked, slid and dragged where they lie' },
  vias: { label: 'Vias', detail: 'Picked and dragged' },
  pads: { label: 'Pads', detail: 'A click shows the pin and its net' },
  regions: { label: 'Regions', detail: 'Pours and keepouts, by their area' },
  graphics: { label: 'Silkscreen, mask & drawing', detail: 'Text, lines and openings' },
  holes: { label: 'Mounting holes', detail: 'Picked and dragged' },
};

/**
 * The selection filter (Altium's): which kinds of thing a click on the 2D board picks. A kind left out is still drawn; a click
 * goes through it to what lies under it — a component under its tracks, a pour under everything. The board's own view state,
 * so agents set it too (`set_ui_state pcbView.unpickable`).
 */
export function PickFilter({ off, set, disabled }: { off: PcbPickKind[]; set(off: PcbPickKind[]): void; disabled?: boolean }) {
  const [at, setAt] = useState<DOMRect | null>(null);
  const button = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    const away = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) setAt(null); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setAt(null); };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key); };
  }, [at]);
  const toggle = (kind: PcbPickKind) => set(off.includes(kind) ? off.filter((item) => item !== kind) : [...off, kind]);
  const picked = PCB_PICK_KINDS.length - off.length;
  return <>
    <button ref={button} className={'btn sm pcb-pick-filter' + (off.length ? ' on' : '')} title={off.length ? `A click picks ${picked} of ${PCB_PICK_KINDS.length} kinds` : 'What a click picks: every kind'} aria-haspopup="dialog" aria-expanded={!!at} disabled={disabled} onClick={() => setAt(at ? null : button.current!.getBoundingClientRect())}>
      <Filter size={14} />Filter{off.length > 0 && <span className="pcb-pick-count">{picked}/{PCB_PICK_KINDS.length}</span>}
    </button>
    {at && createPortal(<div ref={panel} className="pcb-pick-panel" role="dialog" aria-label="What a click picks" style={{ left: at.left, top: at.bottom + 6 }}>
      <div className="pcb-pick-head"><b>What a click picks</b><button className="link" disabled={!off.length} onClick={() => set([])}>All</button></div>
      {PCB_PICK_KINDS.map((kind) => <label key={kind} className="pcb-pick-row">
        <input type="checkbox" checked={!off.includes(kind)} onChange={() => toggle(kind)} />
        <span><b>{KINDS[kind].label}</b><small>{KINDS[kind].detail}</small></span>
      </label>)}
    </div>, document.body)}
  </>;
}
