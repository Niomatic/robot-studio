import { Download, Loader, Puzzle, Radar } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AddonOffer, AddonSummary } from '@core/addons';
import type { FoundPrinter } from '@core/discovery';
import { printerLinkSpec, printerLinkSpecs, type LinkField } from '@core/printerLink';
import type { Machine } from '@core/workshop';
import { request, useApp } from '@/state/store';

type Fields = Record<string, string | string[]>;

/** How many places of a list are shown: the filled ones and a few to fill, in fours. */
const shown = (field: LinkField, items: string[]) => Math.min(field.max ?? 8, Math.max(4, Math.ceil((items.length + 1) / 4) * 4));

/**
 * How a sliced file reaches a printer (brief 174): a folder — an SD card, a USB stick — or the printer on the local
 * network, with the key it asks for. The kinds every printer may use are the app's own; a kind that is one maker's
 * alone comes with an add-on (brief 200), which says as data what its link holds — the fields below are drawn from
 * that, and an add-on that is offered and not installed is installed from here, by the person's own click. The key
 * is sent to the server and kept there; the window is only told that one is kept.
 */
export function LinkFields({ machine }: { machine: Machine }) {
  const toast = useApp((s) => s.toast);
  // The kinds of link follow the add-ons: read again when they change.
  const addons = useApp((s) => s.addons);
  const [kind, setKind] = useState(machine.link?.kind ?? '');
  const [address, setAddress] = useState(machine.link?.address ?? '');
  const [fields, setFields] = useState<Fields>(machine.link?.fields ?? {});
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [installing, setInstalling] = useState<string | null>(null);
  // What the network answered when it was asked who is a printer: null until asked, 'asking' while it is.
  const [found, setFound] = useState<FoundPrinter[] | 'asking' | null>(null);
  const look = async () => {
    setFound('asking');
    setFound((await request<FoundPrinter[]>('printer.find')) ?? []);
  };
  useEffect(() => {
    setKind(machine.link?.kind ?? '');
    setAddress(machine.link?.address ?? '');
    setFields(machine.link?.fields ?? {});
    setKey('');
    void request<string[]>('printer.keys').then((ids) => setHasKey(!!ids?.includes(machine.id)));
  }, [machine]);

  const specs = printerLinkSpecs();
  const info = kind ? printerLinkSpec(kind) : undefined;
  // A link of a kind nothing here knows: its add-on is not installed on this computer.
  const missing = !!kind && !info;
  // The add-ons that would bring more kinds of link, offered and not installed.
  const more = (addons?.offers ?? []).filter((offer) => offer.state === 'new' && offer.provides.printerLinks?.length);
  const offerOfKind = more.find((offer) => offer.provides.printerLinks!.some((link) => link.kind === kind));
  const said = (f: Fields) => JSON.stringify(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? v.map((item) => item.trim()).join('\n').replace(/\n+$/, '') : v.trim()]).filter(([, v]) => v)));
  const changed = kind !== (machine.link?.kind ?? '') || address.trim() !== (machine.link?.address ?? '') || said(fields) !== said(machine.link?.fields ?? {}) || key !== '';

  const install = async (offer: AddonOffer) => {
    setInstalling(offer.id);
    const done = await request<AddonSummary>('addons.install', { source: offer.source, id: offer.id });
    setInstalling(null);
    if (done) toast('info', `${done.name} ${done.version} is installed.`);
  };
  const save = async () => {
    const saved = await request<Machine>('workshop.setMachine', { id: machine.id, link: kind ? { kind, address, ...(Object.keys(fields).length ? { fields } : {}) } : null });
    if (!saved) return;
    if (key && info?.key) {
      const kept = await request<{ hasKey: boolean }>('printer.setKey', { id: machine.id, key });
      if (kept) setHasKey(kept.hasKey);
    }
    setKey('');
    toast('info', kind ? `Files reach ${machine.name} by ${info?.reach === 'folder' ? 'a folder' : (info?.label ?? kind)}.` : `${machine.name} has no link any more.`);
  };
  const forget = async () => {
    const kept = await request<{ hasKey: boolean }>('printer.setKey', { id: machine.id, key: null });
    if (kept) setHasKey(kept.hasKey);
  };
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();
  const labelOf = (k: string) => printerLinkSpec(k)?.label ?? k;

  return (
    <div className="wk-field wk-link">
      <label>
        How files reach it <i>where a sliced part is sent</i>
      </label>
      <div className="wk-link-row">
        <select className="input" value={kind} onChange={(e) => (setKind(e.target.value), setAddress(''), setFields({}))} onKeyDown={stop}>
          <option value="">Not said — I carry the file myself</option>
          {specs.map((spec) => (
            <option key={spec.kind} value={spec.kind}>
              {spec.label}
            </option>
          ))}
          {missing && <option value={kind}>{kind} — its add-on is not installed</option>}
        </select>
        {info && <input className="input" value={address} placeholder={info.reach === 'folder' ? `The folder's full path: ${info.example}` : `Its address on your network: ${info.example}`} onChange={(e) => setAddress(e.target.value)} onKeyDown={stop} />}
      </div>
      {missing && (
        <span className="wk-slicer-hint warn">
          This printer's link is of a kind that comes with an add-on, which is not installed on this computer: nothing is sent through it until it is.
          {offerOfKind ? '' : ' Settings → Add-ons lists what is offered.'}
        </span>
      )}
      <div className="wk-found">
        <button className="btn sm" disabled={found === 'asking'} title="Asks the local network who is a printer, for a few seconds: PrusaLink, OctoPrint and Klipper answer, and each installed add-on looks for its maker's printers" onClick={() => void look()}>
          <Radar size={13} /> {found === 'asking' ? 'Looking…' : 'Look for printers on this network'}
        </button>
        {Array.isArray(found) && !found.length && <span className="wk-slicer-hint">Nothing announced itself as a printer. A folder — its card or stick — works for every printer.</span>}
        {Array.isArray(found) &&
          found.map((p) => (
            <button key={`${p.kind} ${p.address}`} className="wk-found-item" title={`Use it: ${labelOf(p.kind)} at ${p.address}`} onClick={() => (setKind(p.kind), setAddress(p.address), setFields(p.fields ?? {}))}>
              <b>{p.name}</b>
              <span>
                {labelOf(p.kind)} · {p.address}
                {p.says ? ` · ${p.says}` : ''}
              </span>
            </button>
          ))}
      </div>
      {more.length > 0 && (
        <div className="wk-addons">
          <span className="wk-slicer-hint">
            <Puzzle size={12} /> A printer that is reached its maker's own way gets its link from an add-on — installed when you need it, not before:
          </span>
          {more.map((offer) => (
            <button key={offer.id} className="btn sm" disabled={installing !== null} title={`${offer.description} Installing it puts a program of ${Math.max(1, Math.round(offer.bytes / 1000))} kB on this computer, which runs as part of Robot Studio.`} onClick={() => void install(offer)}>
              {installing === offer.id ? <Loader size={13} className="spin" /> : <Download size={13} />} {offer.name}
            </button>
          ))}
        </div>
      )}
      {info?.key && (
        <div className="wk-link-row">
          <span className="wk-link-key">{info.key.label}</span>
          <input className="input" type="password" autoComplete="off" value={key} placeholder={hasKey ? 'One is kept on this computer — type to replace it' : info.key.hint} onChange={(e) => setKey(e.target.value)} onKeyDown={stop} />
          {hasKey && (
            <button className="btn sm ghost" title="Forget the key kept for this printer" onClick={() => void forget()}>
              Forget
            </button>
          )}
        </div>
      )}
      {(info?.fields ?? []).map((field) => {
        if (field.kind !== 'list') {
          const value = typeof fields[field.key] === 'string' ? (fields[field.key] as string) : '';
          return (
            <div key={field.key} className="wk-link-row">
              <span className="wk-link-key">{field.label}</span>
              <input className="input" value={value} placeholder={field.hint} title={field.hint} onChange={(e) => setFields({ ...fields, [field.key]: e.target.value })} onKeyDown={stop} />
            </div>
          );
        }
        const items = Array.isArray(fields[field.key]) ? (fields[field.key] as string[]) : [];
        const set = (at: number, value: string) => setFields({ ...fields, [field.key]: Array.from({ length: Math.max(items.length, at + 1) }, (_, i) => (i === at ? value : (items[i] ?? ''))) });
        return (
          <div key={field.key} className="wk-link-list">
            <span className="wk-link-key" title={field.hint}>
              {field.label}
            </span>
            <div className="wk-link-items">
              {Array.from({ length: shown(field, items) }, (_, i) => (
                <input key={i} className="input" value={items[i] ?? ''} placeholder={`${field.item ?? 'Item'} ${i + 1}`} list={field.of === 'material' ? `wk-link-materials-${machine.id}` : undefined} onChange={(e) => set(i, e.target.value)} onKeyDown={stop} />
              ))}
            </div>
            {field.hint && <span className="wk-slicer-hint">{field.hint}</span>}
          </div>
        );
      })}
      <datalist id={`wk-link-materials-${machine.id}`}>
        {machine.materials.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <span className="wk-slicer-hint">{info ? `${info.label}: ${info.what}.${info.canStart ? (info.startNeeds ? ` To start the print from here it needs ${info.startNeeds}; without, the print is started at the printer.` : ' It can also be told to start the print.') : ''} A printer is reached on your own network only.` : 'With a link, a sliced part is sent from the Make sheet — by you, or by an agent after your yes.'}</span>
      {changed && !missing && (
        <div className="wk-actions">
          <button className="btn primary" disabled={!!kind && !address.trim()} onClick={() => void save()}>
            Save the link
          </button>
        </div>
      )}
    </div>
  );
}
