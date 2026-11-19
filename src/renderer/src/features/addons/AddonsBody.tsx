import { Check, Download, Globe, Package, Plus, Puzzle, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { OWN_SOURCE, providesText, type AddonOffer, type AddonSummary, type AddonsState } from '@core/addons';
import { request, useApp } from '@/state/store';
import '@/features/libraries/libraries.css';
import './addons.css';

const size = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`);
const host = (source: string) => {
  if (source === OWN_SOURCE) return 'Robot Studio itself';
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
          <span>{addon.source === OWN_SOURCE ? 'Official · part of Robot Studio' : `From ${host(addon.source)}`}</span>
          {addon.publisher && <span>By {addon.publisher}</span>}
        </div>
        {addon.problem && <div className="lib-problem">It is added and could not be loaded: {addon.problem}</div>}
      </div>
      <button className="btn sm danger" disabled={busy} title={addon.source === OWN_SOURCE ? 'Take this add-on out of the running app. It stays in Robot Studio\'s folder of add-ons, to be added again. What it brought is gone at once; a printer keeps the link and the profiles it had.' : 'Take this add-on off this computer. What it brought is gone at once; a printer keeps the link and the profiles it had.'} onClick={onRemove}>
        <Trash2 size={13} /> Remove
      </button>
    </div>
  );
}

function Offer({ offer, busy, onInstall }: { offer: AddonOffer; busy: boolean; onInstall(): void }) {
  const own = offer.source === OWN_SOURCE;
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
          {providesText(offer.provides).map((line) => (
            <span key={line}>{line}</span>
          ))}
          <span>{size(offer.bytes)}</span>
        </div>
      </div>
      {offer.state === 'installed' ? (
        <span className="lib-done">
          <Check size={13} /> Added
        </span>
      ) : (
        <button className="btn sm primary" disabled={busy} title={offer.state === 'update' ? 'Bring it up to this version' : own ? 'Make it part of the running app: it is used from Robot Studio\'s own folder of add-ons, nothing is downloaded' : 'Fetch it, hold every file to its manifest, and load it: a program that then runs as part of Robot Studio'} onClick={onInstall}>
          {busy ? <RefreshCw size={13} className="spin" /> : <Download size={13} />} {offer.state === 'update' ? 'Update' : own ? 'Add' : 'Install'}
        </button>
      )}
    </div>
  );
}

/**
 * The add-ons of this computer (briefs 200, 202), a page of Settings: what is added to the running app, and what is
 * offered — the official add-ons, which are part of Robot Studio's own code and are used in place once added, and
 * those of the addresses the person gave — each with one button. Showing the page reads the sources again.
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
      if (done) toast('info', `${done.name} ${done.version} is added${providesText(done.provides).length ? `: ${providesText(done.provides).join(', ').toLowerCase()}` : ''}.`);
    });
  const offered = (source: string) => addons.offers.filter((offer) => offer.source === source);

  return (
    <>
      <p>
        Robot Studio keeps what every robot needs. What is one maker's alone, or heavy and not for everybody — a slicer for the printers PrusaSlicer does not know, a printer that is reached its maker's own way, later a machine's controller or a file format — is an add-on. The official add-ons are part of
        Robot Studio's own code: they are all here, in one folder, and none of them is part of the running app until you add it. A program an add-on runs, such as a slicer, is still a download of its own, fetched where it is used (Workshop → a printer → Slicer).
      </p>

      <h4>Added</h4>
      {addons.installed.length === 0 && <div className="lib-empty">No add-on is added: the app runs with what every robot needs, and nothing more.</div>}
      <div className="lib-list">
        {addons.installed.map((addon) => (
          <Installed key={addon.id} addon={addon} busy={busy !== null} onRemove={() => void run(`remove ${addon.id}`, () => request('addons.remove', { id: addon.id }))} />
        ))}
      </div>

      <h4>To add</h4>
      {addons.sources.length === 0 && <div className="lib-empty">Nothing is offered yet. A source is the address of a list of add-ons — add one below.</div>}
      {addons.sources.map((source) => (
        <div key={source.id} className="lib-source">
          <div className="lib-source-head">
            {source.id === OWN_SOURCE ? <Package size={14} /> : <Globe size={14} />}
            <div className="lib-text">
              <div className="lib-name">{source.name ?? host(source.id)}</div>
              <div className="lib-url" title={source.id}>
                {source.id === OWN_SOURCE ? 'The official add-ons. Their code is part of Robot Studio, in its folder of add-ons: adding one downloads nothing' : source.id}
              </div>
            </div>
            <button className="icon-btn sm" title="Read what is offered again" disabled={busy !== null} onClick={() => void run(`refresh ${source.id}`, () => request('addons.state', { refresh: true }))}>
              <RefreshCw size={13} className={busy === `refresh ${source.id}` ? 'spin' : ''} />
            </button>
            {source.id !== OWN_SOURCE && (
              <button className="icon-btn sm" title="Forget this source. The add-ons added from it stay." disabled={busy !== null} onClick={() => void run(`forget ${source.id}`, () => request('addons.removeSource', { url: source.id }))}>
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
        An add-on is a program: once added it runs on this computer as part of Robot Studio. The official ones are Robot Studio's own code; add one from an address only where you trust it. Every file is held to the size and SHA-256 its manifest gives before it is used; nothing is signed, and nothing runs in a sandbox.
      </p>
    </>
  );
}
