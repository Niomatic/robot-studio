import { CopyPlus } from 'lucide-react';
import { useState } from 'react';
import { MAX_REPEAT } from '@core/commands/schematicCopy';
import { AUTO_NET } from '@core/commands/shared';
import { SCH } from '@core/schematic';
import { dispatch, useApp } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/**
 * A piece of circuit repeated as channels (brief 166, S3): how many more, laid across or down — each copy with its own nets,
 * the supplies shared — as Altium repeats a channel. One step.
 */
export function SchematicRepeatDialog({ ids, close }: { ids: string[]; close(): void }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const [count, setCount] = useState('3');
  const [way, setWay] = useState<'across' | 'down'>('across');
  const [busy, setBusy] = useState(false);
  const n = Number(count), valid = Number.isInteger(n) && n >= 1 && n <= MAX_REPEAT;
  const parts = ids.filter((id) => project.parts.some((part) => part.id === id));
  // What the copies' nets will be called: the named nets among the parts, numbered on.
  const named = project.nets.filter((net) => !AUTO_NET.test(net.name) && net.nodes.filter((node) => parts.includes(node.partId)).length >= 2).map((net) => net.name);
  const repeat = async () => {
    if (!valid || busy || !parts.length) return;
    setBusy(true);
    const tall = project.parts.filter((part) => parts.includes(part.id) && part.schematic).map((part) => part.schematic!.y);
    const height = tall.length ? Math.max(...tall) - Math.min(...tall) : 0;
    const step = way === 'across' ? undefined : { dx: 0, dy: Math.ceil((height + 200) / SCH.grid) * SCH.grid };
    const result = await dispatch<{ ids: string[] }>({ type: 'schematic.repeat', ids: parts, count: n, ...(step ? { step } : {}) });
    setBusy(false);
    if (result) { select(result.ids); close(); }
  };
  return <SchematicModal title="Repeat as channels" description={`${parts.length} symbol${parts.length === 1 ? '' : 's'} copied as a channel, as many times as asked: each copy with its own nets, the supplies shared.`} close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void repeat(); }}>
      <div className="schematic-dialog-body">
        <div className="schematic-add-pair">
          <div><label htmlFor="schematic-repeat-count">More copies</label><input id="schematic-repeat-count" data-autofocus inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value)} /></div>
          <div><label>Laid</label><div className="seg" role="radiogroup" aria-label="Laid">{(['across', 'down'] as const).map((item) => <button key={item} type="button" role="radio" aria-checked={way === item} className={way === item ? 'on' : ''} onClick={() => setWay(item)}>{item === 'across' ? 'Across' : 'Down'}</button>)}</div></div>
        </div>
        <div className="dialog-callout"><CopyPlus size={15} /><span>{named.length ? `Its nets are numbered on: ${named.slice(0, 3).map((name) => `${name}_2, ${name}_3 …`).join('; ')}.` : 'The connections among the copied symbols are copied with each channel.'} A connection to a symbol that is not repeated is left out.</span></div>
        {!valid && count.trim() !== '' && <p className="dialog-note">From 1 to {MAX_REPEAT} more copies.</p>}
      </div>
      <footer>
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button className="btn primary" disabled={!valid || busy || !parts.length}>{busy ? 'Repeating…' : `Add ${valid ? n : ''} cop${n === 1 ? 'y' : 'ies'}`}</button>
      </footer>
    </form>
  </SchematicModal>;
}
