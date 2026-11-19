import { useEffect, useState } from 'react';
import { PRINTER_LINK, PRINTER_LINK_KINDS, type PrinterLinkKind } from '@core/printerLink';
import type { Machine } from '@core/workshop';
import { request, useApp } from '@/state/store';

/**
 * How a sliced file reaches a printer (brief 174): a folder — an SD card, a USB stick — or the printer's own web
 * interface on the local network, with the key it asks for. The key is sent to the server and kept there; the
 * window is only told that one is kept.
 */
export function LinkFields({ machine }: { machine: Machine }) {
  const toast = useApp((s) => s.toast);
  const [kind, setKind] = useState<PrinterLinkKind | ''>(machine.link?.kind ?? '');
  const [address, setAddress] = useState(machine.link?.address ?? '');
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  useEffect(() => {
    setKind(machine.link?.kind ?? '');
    setAddress(machine.link?.address ?? '');
    setKey('');
    void request<string[]>('printer.keys').then((ids) => setHasKey(!!ids?.includes(machine.id)));
  }, [machine]);

  const info = kind ? PRINTER_LINK[kind] : undefined;
  const changed = kind !== (machine.link?.kind ?? '') || address.trim() !== (machine.link?.address ?? '') || key !== '';
  const save = async () => {
    const saved = await request<Machine>('workshop.setMachine', { id: machine.id, link: kind ? { kind, address } : null });
    if (!saved) return;
    if (key && info && info.key !== 'none') {
      const kept = await request<{ hasKey: boolean }>('printer.setKey', { id: machine.id, key });
      if (kept) setHasKey(kept.hasKey);
    }
    setKey('');
    toast('info', kind ? `Files reach ${machine.name} by ${PRINTER_LINK[kind].label.toLowerCase()}.` : `${machine.name} has no link any more.`);
  };
  const forget = async () => {
    const kept = await request<{ hasKey: boolean }>('printer.setKey', { id: machine.id, key: null });
    if (kept) setHasKey(kept.hasKey);
  };
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();

  return (
    <div className="wk-field wk-link">
      <label>
        How files reach it <i>where a sliced part is sent</i>
      </label>
      <div className="wk-link-row">
        <select className="input" value={kind} onChange={(e) => (setKind(e.target.value as PrinterLinkKind | ''), setAddress(''))} onKeyDown={stop}>
          <option value="">Not said — I carry the file myself</option>
          {PRINTER_LINK_KINDS.map((k) => (
            <option key={k} value={k}>
              {PRINTER_LINK[k].label}
            </option>
          ))}
        </select>
        {info && <input className="input" value={address} placeholder={kind === 'folder' ? `The folder's full path: ${info.example}` : `Its address on your network: ${info.example}`} onChange={(e) => setAddress(e.target.value)} onKeyDown={stop} />}
      </div>
      {info && info.key !== 'none' && (
        <div className="wk-link-row">
          <span className="wk-link-key">API key{info.key === 'optional' ? ' (if it asks for one)' : ''}</span>
          <input className="input" type="password" autoComplete="off" value={key} placeholder={hasKey ? 'A key is kept on this computer — type to replace it' : "As the printer's own settings show it"} onChange={(e) => setKey(e.target.value)} onKeyDown={stop} />
          {hasKey && (
            <button className="btn sm ghost" title="Forget the key kept for this printer" onClick={() => void forget()}>
              Forget
            </button>
          )}
        </div>
      )}
      <span className="wk-slicer-hint">{info ? `${info.label}: ${info.what}.${info.canStart ? ' It can also be told to start the print.' : ''} A printer is reached on your own network only.` : 'With a link, a sliced part is sent from the Make sheet — by you, or by an agent after your yes.'}</span>
      {changed && (
        <div className="wk-actions">
          <button className="btn primary" disabled={!!kind && !address.trim()} onClick={() => void save()}>
            Save the link
          </button>
        </div>
      )}
    </div>
  );
}
