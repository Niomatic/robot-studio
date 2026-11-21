import { Box, Check } from 'lucide-react';
import { PROCESS_LABEL } from '@core/types';
import { PartThumbnail } from './PartThumbnail';
import { ProcessIcon } from './ProcessGraphic';
import { partSize, type PartEntry } from './partsModel';

/** A design is listed once, with its actual material, size and assembly quantity. */
export function CustomParts({ entries, selectedId, onSelect, onEdit }: {
  entries: PartEntry[];
  selectedId: string | null;
  onSelect(id: string): void;
  onEdit(id: string): void;
}) {
  return <div className="parts-cards" aria-label="Custom designs">
    {entries.map(({ module: m, quantity }) => <button key={m.id} className="parts-card" aria-pressed={selectedId === m.id} title={m.board ? 'Double-click to edit in PCB' : 'Double-click to edit design'} onClick={() => onSelect(m.id)} onDoubleClick={() => onEdit(m.id)}>
      <div className="parts-card-picture"><PartThumbnail module={m} /><span className="parts-card-check"><Check size={12} /></span></div>
      <div className="parts-card-body"><strong>{m.name}</strong><span>{m.manufacturing?.material ?? 'Material not set'}</span><small className="mono">{partSize(m)}</small>
        <div className="parts-card-foot"><span data-process={m.manufacturing?.process}>{m.manufacturing ? <ProcessIcon process={m.manufacturing.process} size={13} /> : <Box size={13} />}{m.manufacturing ? PROCESS_LABEL[m.manufacturing.process] : 'Process not set'}</span><span className="mono" title="Instances in the robot">×{quantity}</span></div>
      </div>
    </button>)}
  </div>;
}
