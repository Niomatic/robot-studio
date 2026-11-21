import { ArrowRight, ChevronDown, CircleCheck, CircuitBoard, Loader, Shapes, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { refRanges, type MakeGroup, type MakeItem, type PartFit, type ShopMachine } from '@core/build';
import { MAKING_OP } from '@core/making';
import { durationText } from '@core/slicing';
import { fitOf, type Machine } from '@core/workshop';
import { useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import { useSliceOf, useSlicing } from '@/features/build/workshop/SliceBar';
import { ExportMenu } from './ExportMenu';
import { OP_ICON } from './ops';
import { PartSpec } from './PartSpec';

const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${g >= 100 ? Math.round(g) : Math.round(g * 10) / 10} g`);

/**
 * One made part in the Make sheet (brief 203): its picture, its name and how many, the steps of its route at a glance,
 * its mass, where it stands, and one Export for its files. A click opens what a workshop needs to know of it — the
 * route step by step, its specification, and making it on the machine.
 */
export function PartRow({ item, group, shop, open, onToggle }: { item: MakeItem; group: MakeGroup; shop?: ShopMachine; open: boolean; onToggle(): void }) {
  const def = useLookup()(item.moduleId);
  const [printerId, setPrinterId] = useState('');
  const printers = group.shop === '3d-print' ? (shop?.choices ?? []) : undefined;
  const target = printers?.length === 1 ? printers[0] : printers?.find((printer) => printer.id === printerId);
  const machine = target ?? shop?.machine;
  const fit = target && target !== shop?.machine && item.size_mm
    ? { moduleId: item.moduleId, name: item.name, fit: fitOf(item.size_mm, target, item.print?.down) }
    : shop?.parts.find((part) => part.moduleId === item.moduleId);
  const printer = printers && machine?.kind === 'printer' ? machine : undefined;
  const sliced = useSliceOf(item, printer);
  const slicing = useSlicing().ids.has(item.moduleId);
  return (
    <div className={`mk-row ${open ? 'open' : ''}`}>
      <div className="mk-row-main" onClick={onToggle}>
        <button className="mk-identity" type="button" aria-expanded={open} title={open ? 'Collapse part details' : 'Expand part details'}>
          <PartThumb def={def} size={32} fallback={<Shapes size={16} />} />
          <span className="mk-name">
            <span className="mk-name-top">
              <b>{item.name}</b>
              <span className="mk-qty">× {item.quantity}</span>
            </span>
            <span className="mk-sub">
              <span className="mono">{refRanges(item.refs, 22)}</span>
              {item.size_mm && <span>{item.size_mm.map((n) => Math.round(n * 10) / 10).join(' × ')} mm</span>}
            </span>
          </span>
        </button>
        <span className="mk-route">
          {group.shop === 'pcb' ? (
            <span className="mk-op shape" title="Made by a board house from its board's fabrication files">
              <CircuitBoard size={12} />
              Board house
            </span>
          ) : item.steps.length ? (
            item.steps.map((s, i) => {
              const Icon = OP_ICON[s.op];
              return (
                <span key={i} className="mk-route-step">
                  {i > 0 && <ArrowRight size={11} className="mk-route-arrow" />}
                  <span className={`mk-op ${i === 0 ? 'shape' : ''}`} title={MAKING_OP[s.op].what}>
                    <Icon size={12} />
                    {s.label}
                  </span>
                </span>
              );
            })
          ) : (
            <span className="mk-route-none">
              <TriangleAlert size={12} /> Route not said
            </span>
          )}
        </span>
        <span className="mk-row-meta">
          <span className="mk-mass">
            {item.mass_g !== undefined ? grams(item.mass_g) : '—'}
            <i>each</i>
          </span>
          <span className="mk-status">
            <Status item={item} fit={fit} printer={printer} sliced={sliced} slicing={slicing} />
          </span>
          <span className="mk-actions" onClick={(e) => e.stopPropagation()}>
            <ExportMenu item={item} slice={sliced.result && !sliced.stale ? sliced.result : undefined} />
          </span>
          <ChevronDown size={15} className="mk-chev" aria-hidden="true" />
        </span>
      </div>
      {open && (
        <PartSpec
          item={item} group={group} def={def} fit={fit} machine={machine}
          print={printers && { printers, target, choose: setPrinterId }}
        />
      )}
    </div>
  );
}

/** Where the part stands, in one mark: what stops it first, else its slice, else that it fits. */
function Status({ item, fit, printer, sliced, slicing }: { item: MakeItem; fit?: PartFit; printer?: Machine; sliced: ReturnType<typeof useSliceOf>; slicing: boolean }) {
  if (fit?.fit.fits === 'no') return <Chip tone="bad" icon={<TriangleAlert size={12} />} text="Too large" title={fit.fit.text} />;
  if (slicing) return <Chip tone="busy" icon={<Loader size={12} className="spin" />} text="Slicing…" />;
  if (printer) {
    if (sliced.result && !sliced.stale) return <Chip tone="ok" icon={<CircleCheck size={12} />} text={sliced.result.time_s !== undefined ? durationText(sliced.result.time_s) : 'Sliced'} title={`Sliced for ${printer.name}${sliced.result.filament_g !== undefined ? ` · ${grams(sliced.result.filament_g)} of filament` : ''} — each piece`} />;
    if (sliced.result) return <Chip tone="warn" icon={<TriangleAlert size={12} />} text="Slice out of date" title="The part or the printer's setup changed since it was sliced" />;
    if (fit?.fit.fits === 'upright') return <Chip tone="warn" icon={<TriangleAlert size={12} />} text="Only upright" title={fit.fit.text} />;
    return <Chip tone="" text="Not sliced" title={sliced.why ?? `Not sliced for ${printer.name} yet`} />;
  }
  if (fit?.fit.fits === 'upright') return <Chip tone="warn" icon={<TriangleAlert size={12} />} text="Only upright" title={fit.fit.text} />;
  if (fit?.fit.fits === 'yes') return <Chip tone="ok" icon={<CircleCheck size={12} />} text="Fits" title={`It fits the machine it is made on`} />;
  if (!item.formats.length) return <Chip tone="warn" icon={<TriangleAlert size={12} />} text="No solid" title="Drawn from simple shapes, not as an exact solid" />;
  return null;
}

const Chip = ({ tone, icon, text, title }: { tone: string; icon?: ReactNode; text: string; title?: string }) => (
  <span className={`mk-chip ${tone}`} title={title}>
    {icon}
    {text}
  </span>
);
