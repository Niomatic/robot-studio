import { Check, Download, Globe, Package, Plus, Puzzle, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { OWN_SOURCE, providesText, type AddonOffer, type AddonSummary, type AddonsState } from '@core/addons';
import { request, useApp } from '@/state/store';
import '@/features/libraries/libraries.css';
import './addons.css';

const size = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`);
const host = (source: string) => {
  if (source === OWN_SOURCE) return 'beside Robot Studio';
  try {
    return new URL(source).host;
  } catch {
    return source;
  }
};

function Installed({ addon, busy, onRemove }: { addon: AddonSummary; busy: boolean; onRemove(): void }) {
  return (
    <div className="lib-row">
      <div className={`lib-kind addon ${addon.loaded ? '' : 'bad'}`} title={addon.loaded ? 'Its code is running' : 'It could not be loaded'}>
        {addon.loaded ? <Puzzle size={17} /> : <TriangleAlert size={17} />}
      </div>
      <div className="lib-text">
        <div className="lib-name">
          {addon.name} <span className="lib-version">{addon.version}</span>
        </div>
        <div className="lib-about">{addon.description}</div>
        <div className="lib-facts">
          {providesText(addon.provides).map((line) => (
            <span key={line}>{line}</span>
          ))}
          <span>{size(addon.bytes)}</span>
          <span>From {host(addon.source)}</span>
          {addon.publisher && <span>By {addon.publisher}</span>}
        </div>
        {addon.problem && <div className="lib-problem">It is installed and could not be loaded: {addon.problem}</div>}
      </div>
      <button className="btn sm danger" disabled={busy} title="Take this add-on off this computer. What it brought is gone at once; a printer keeps the link it had." onClick={onRemove}>
        <Trash2 size={13} /> Remove
      </button>
    </div>
  );
}

function Offer({ offer, busy, onInstall }: { offer: AddonOffer; busy: boolean; onInstall(): void }) {
  return (
    <div className="lib-row">
      <div className="lib-kind addon">
        <Package size={17} />
      </div>
      <div className="lib-text">
        <div className="lib-name">
          {offer.name} <span className="lib-version">{offer.version}</span>
        </div>
        <div className="lib-about">{offer.description}</div>
        <div className="lib-facts">
          {(offer.provides.printerLinks ?? []).map((link) => (
            <span key={link.kind}>Printer link: {link.label}</span>
          ))}
          <span>{size(offer.bytes)}</span>
        </div>
      </div>
      {offer.state === 'installed' ? (
        <span className="lib-done">
          <Check size={13} /> Installed
        </span>
      ) : (
        <button className="btn sm primary" disabled={busy} title={offer.state === 'update' ? 'Bring it up to this version' : 'Fetch it, hold every file to its manifest, and load it: a program that then runs as part of Robot Studio'} onClick={onInstall}>
          {busy ? <RefreshCw size={13} className="spin" /> : <Download size={13} />} {offer.state === 'update' ? 'Update' : 'Install'}
        </button>
      )}
    </div>
  );
}

/**
 * The add-ons of this computer (brief 200), a page of Settings: what is installed, and what is offered — by the
 * add-ons that came beside the app and by the addresses the person added — each with one button. Showing the page
 * reads the sources again.
 */
export function AddonsBody() {
  const addons = useApp((s) => s.addons);
  const toast = useApp((s) => s.toast);
  const [address, setAddress] = useState('');
  /** What is being fetched or changed: a key per button, so only that one waits. */
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    void request<AddonsState>('addons.state', { refresh: true });
  }, []);

  if (!addons) return null;
  const run = async (key: string, work: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await work();
    } finally {
      setBusy(null);
    }
  };
  const install = (offer: AddonOffer) =>
    run(`install ${offer.id}`, async () => {
      const done = await request<AddonSummary>('addons.install', { source: offer.source, id: offer.id });
      if (done) toast('info', `${done.name} ${done.version} is installed${providesText(done.provides).length ? `: ${providesText(done.provides).join(', ').toLowerCase()}` : ''}.`);
    });
  const offered = (source: string) => addons.offers.filter((offer) => offer.source === source);

  return (
    <>
      <p>
        Robot Studio keeps what every robot needs. What is one maker's alone, or heavy and not for everybody — a printer that is reached its maker's own way, a machine's controller, a file format — is an add-on: you install it when you need it, and it is not part of the app until then. A program the studio only runs,
        such as a slicer, is not an add-on: it is downloaded where it is used (Settings → Programs, Workshop).
      </p>

      <h4>On this computer</h4>
      {addons.installed.length === 0 && <div className="lib-empty">No add-on is installed.</div>}
      <div className="lib-list">
        {addons.installed.map((addon) => (
          <Installed key={addon.id} addon={addon} busy={busy !== null} onRemove={() => void run(`remove ${addon.id}`, () => request('addons.remove', { id: addon.id }))} />
        ))}
      </div>

      <h4>To install</h4>
      {addons.sources.length === 0 && <div className="lib-empty">Nothing is offered yet. A source is the address of a list of add-ons — add one below.</div>}
      {addons.sources.map((source) => (
        <div key={source.id} className="lib-source">
          <div className="lib-source-head">
            {source.id === OWN_SOURCE ? <Package size={14} /> : <Globe size={14} />}
            <div className="lib-text">
              <div className="lib-name">{source.name ?? host(source.id)}</div>
              <div className="lib-url" title={source.id}>
                {source.id === OWN_SOURCE ? 'The add-ons that came with this copy of Robot Studio: here to install, not installed' : source.id}
              </div>
            </div>
            <button className="icon-btn sm" title="Read what is offered again" disabled={busy !== null} onClick={() => void run(`refresh ${source.id}`, () => request('addons.state', { refresh: true }))}>
              <RefreshCw size={13} className={busy === `refresh ${source.id}` ? 'spin' : ''} />
            </button>
            {source.id !== OWN_SOURCE && (
              <button className="icon-btn sm" title="Forget this source. The add-ons installed from it stay." disabled={busy !== null} onClick={() => void run(`forget ${source.id}`, () => request('addons.removeSource', { url: source.id }))}>
                <Trash2 size={13} />
              </button>
            )}
          </div>
          {source.error && <div className="lib-problem">It could not be read: {source.error}</div>}
          {!source.error && offered(source.id).length === 0 && <div className="lib-empty">It offers nothing that is not offered above.</div>}
          {offered(source.id).length > 0 && (
            <div className="lib-list">
              {offered(source.id).map((offer) => (
                <Offer key={offer.id} offer={offer} busy={busy === `install ${offer.id}`} onInstall={() => void install(offer)} />
              ))}
            </div>
          )}
        </div>
      ))}

      <form
        className="lib-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (address.trim())
            void run('source', async () => {
              if (await request('addons.addSource', { url: address })) setAddress('');
            });
        }}
      >
        <input className="input" value={address} placeholder="https://… the address of an index of add-ons" spellCheck={false} onChange={(e) => setAddress(e.target.value)} />
        <button className="btn" type="submit" disabled={!address.trim() || busy !== null}>
          {busy === 'source' ? <RefreshCw size={13} className="spin" /> : <Plus size={14} />} Add source
        </button>
      </form>
      <p className="lib-hint">
        An add-on is a program: once installed it runs on this computer as part of Robot Studio. Install one only from where you trust. Every file is held to the size and SHA-256 its manifest gives before it is used; nothing is signed, and nothing runs in a sandbox.
      </p>
    </>
  );
}
