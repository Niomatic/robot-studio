import { ArrowUpRight, Box, ChevronRight, Package } from 'lucide-react';
import { useState } from 'react';
import { refRanges, type KitLine } from '@core/build';
import { useApp, useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import './parts.css';

export function StepParts({ kit, onOpen }: { kit: KitLine[]; onOpen?(): void }) {
  const [open, setOpen] = useState(false);
  if (!kit.length) return null;
  const pieces = kit.reduce((count, line) => count + line.quantity, 0);

  return (
    <details className="as-step-parts" onToggle={(event) => {
      setOpen(event.currentTarget.open);
      if (event.currentTarget.open) onOpen?.();
    }}>
      <summary className="as-step-parts-summary">
        <Package size={16} aria-hidden="true" />
        <span className="as-step-parts-title">Parts in this step</span>
        <span className="as-parts-meta">{pieces} {pieces === 1 ? 'piece' : 'pieces'}</span>
        <ChevronRight size={15} className="as-parts-chevron" aria-hidden="true" />
      </summary>
      {open && <KitParts kit={kit} />}
    </details>
  );
}

export function KitParts({ kit }: { kit: KitLine[] }) {
  const lookup = useLookup();
  const openWindow = useApp((s) => s.openWindow);
  const parts = kit.filter((line) => !line.fastener);
  const fasteners = kit.filter((line) => line.fastener);
  const groups = [{ name: 'Components', parts }, { name: 'Fasteners', parts: fasteners }];

  return (
    <div className="as-kit-parts">
      {groups.filter((group) => group.parts.length).map((group) => (
        <div key={group.name} className="as-kit-group">
          <div className="as-kit-group-label">{group.name}</div>
          <ul>
            {group.parts.map((line) => (
              <li key={line.moduleId}>
                <button type="button" className="as-kit-part-row" title={`Open ${line.name} (${line.refs[0]})`} onClick={() => openWindow({ part: line.refs[0] })}>
                  <PartThumb def={lookup(line.moduleId)} size={32} fallback={<Box size={17} aria-hidden="true" />} />
                  <span className="as-kit-part-copy">
                    <span className="as-kit-part-name">{line.name}{line.made && <span className="as-kit-made">Made</span>}</span>
                    <span className="as-kit-part-refs mono">{refRanges(line.refs, 95)}</span>
                  </span>
                  <span className="as-kit-quantity">×{line.quantity}</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
