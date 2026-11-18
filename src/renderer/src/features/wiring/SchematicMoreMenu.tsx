import { EllipsisVertical, FolderOutput, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import '@/features/wiring/schematicExport.css';

/** The place's less frequent actions, behind "⋯" at the end of its bar (brief 120): what a sheet is exported as, KiCad's rule check (brief 166). */
export function SchematicMoreMenu({ exportSchematic, check }: { exportSchematic(): void; check(): void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopImmediatePropagation(); setOpen(false); } };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key, true); };
  }, [open]);
  return <div className="schematic-more" ref={ref}>
    <button className={`icon-btn ${open ? 'active' : ''}`} title="More" aria-label="More schematic actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><EllipsisVertical size={16} /></button>
    {open && <div className="schematic-more-menu" role="menu">
      <button role="menuitem" autoFocus onClick={() => { setOpen(false); exportSchematic(); }}>
        <FolderOutput size={16} /><span><strong>Export…</strong><small>KiCad schematic, PDF, SVG, netlist or a parts list, into a folder you choose</small></span>
      </button>
      <button role="menuitem" onClick={() => { setOpen(false); check(); }}>
        <ShieldCheck size={16} /><span><strong>Electrical rule check</strong><small>KiCad checks every page: pins left open, inputs nothing drives, outputs in conflict</small></span>
      </button>
    </div>}
  </div>;
}
