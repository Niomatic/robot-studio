import { Clapperboard, Eye, Loader, Play, Send, Slice } from 'lucide-react';
import type { ReactNode } from 'react';
import type { MakeItem } from '@core/build';
import { printerLinkSpec } from '@core/printerLink';
import type { Machine } from '@core/workshop';
import { simulateSlice } from '@/features/toolpath/openToolpath';
import { useApp } from '@/state/store';
import { SliceLine, sliceParts, useSliceOf, useSlicing } from '../workshop/SliceBar';
import { useSendSlice } from '../workshop/useSendSlice';
import { PrintAction, PrintWorkflow } from './PrintWorkflow';

export interface PrintTarget {
  printers: Machine[];
  target?: Machine;
  choose(id: string): void;
}

export function PartPrint({ item, printers, target, choose, children }: PrintTarget & { item: MakeItem; children: ReactNode }) {
  const open = useApp((s) => s.setWorkshopDialog);
  const { why, result, stale } = useSliceOf(item, target);
  const busy = useSlicing();
  const slicing = busy.ids.has(item.moduleId);
  const { sending, send } = useSendSlice(item.moduleId, target);
  const link = target?.link;
  const linkSpec = link && printerLinkSpec(link.kind);
  const chooseWhy = printers.length ? 'Choose a 3D printer for this part.' : 'Add a 3D printer in Workshop to enable this action.';
  const sliceWhy = target ? why : chooseWhy;
  const previewWhy = !target ? chooseWhy : slicing ? 'Wait for slicing to finish.' : !result ? `Slice this part for ${target.name} first.` : undefined;
  const freshWhy = previewWhy ?? (target && stale ? `Slice this part again for ${target.name}.` : undefined);
  const linkWhy = !link ? 'Set up how G-code reaches this printer in Workshop.' : !linkSpec ? 'Install the add-on for this printer connection in Settings → Add-ons.' : undefined;
  const sendWhy = freshWhy ?? linkWhy ?? (sending ? 'Sending G-code…' : undefined);
  const sendTitle = link?.kind === 'folder' ? 'Copy the G-code to the output folder' : target && `Send G-code to ${target.name}`;
  const setup = () => target && open({ machine: target.id, tab: 'slicer' });

  return (
    <PrintWorkflow
      printer={
        <>
          {!printers.length ? (
            <p className="mk-print-setup">
              <button type="button" className="bd-link" onClick={() => open({ adding: 'printer' })}>Add a 3D printer</button> to slice and send prints from here.
            </p>
          ) : printers.length === 1 ? (
            <div className="mk-print-current"><span>Printer</span><strong>{target?.name}</strong></div>
          ) : (
            <label className="mk-print-selector">
              <span>Printer</span>
              <select className="input" value={target?.id ?? ''} onChange={(e) => choose(e.target.value)}>
                <option value="" disabled>Choose a 3D printer…</option>
                {printers.map((printer) => <option key={printer.id} value={printer.id}>{printer.name}</option>)}
              </select>
            </label>
          )}
          {children}
        </>
      }
      slice={
        <>
          {result && <SliceLine item={item} result={result} stale={stale} />}
          <PrintAction primary={!result || stale} unavailable={sliceWhy ?? (busy.name !== null ? 'Wait for slicing to finish.' : undefined)} title={target && `Generate G-code for ${target.name}`} onClick={() => target && void sliceParts(target, [item])}>
            {slicing ? <Loader size={13} className="spin" /> : <Slice size={13} />}
            {slicing ? 'Slicing…' : result ? 'Slice again' : 'Slice'}
          </PrintAction>
          {target && why && item.formats.includes('stl') && <button className="btn sm ghost" onClick={setup}>Set up slicer…</button>}
        </>
      }
      preview={
        <>
          <PrintAction unavailable={previewWhy} title="Inspect the sliced layers" onClick={() => target && void simulateSlice(item.moduleId, target.id)}>
            <Eye size={13} /> Preview
          </PrintAction>
          <PrintAction unavailable={previewWhy} title="Play the toolpath from the first move" onClick={() => target && void simulateSlice(item.moduleId, target.id, true)}>
            <Clapperboard size={13} /> Simulate
          </PrintAction>
        </>
      }
      send={
        <>
          <PrintAction unavailable={sendWhy} primary title={sendTitle} onClick={() => void send(false)}>
            {sending ? <Loader size={13} className="spin" /> : <Send size={13} />} {sending ? 'Sending…' : 'Send'}
          </PrintAction>
          {linkSpec?.canStart && (
            <PrintAction unavailable={sendWhy} title={`Send to ${target?.name} and start printing. Make sure the bed is clear and the right filament is loaded.`} onClick={() => void send(true)}>
              <Play size={13} /> Send and print
            </PrintAction>
          )}
          {!freshWhy && linkWhy && <button className="btn sm ghost" onClick={setup}>Set up sending…</button>}
        </>
      }
    />
  );
}
