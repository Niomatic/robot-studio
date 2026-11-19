import { BookOpen, Check, CircuitBoard, Cog, Download, Globe, Library, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LibraryOffer, LibrarySource, LibrarySummary } from '@core/protocol';
import { request, useApp } from '@/state/store';
import './libraries.css';

const KIND = { mechanical: { icon: Cog, label: 'Mechanical' }, electrical: { icon: CircuitBoard, label: 'Electrical' } } as const;

/** Where a library came from, short: the host of its source. */
const host = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

function KindIcon({ kind }: { kind: LibrarySummary['kind'] }) {
  const Icon = KIND[kind].icon;
  return (
    <div className={`lib-kind ${kind}`} title={`${KIND[kind].label} library`}>
      <Icon size={17} />
    </div>
  );
}

/** A library that is in effect: what it is, what it holds, and — one that was added — taking it out. */
function Installed({ item, busy, onRemove }: { item: LibrarySummary; busy: boolean; onRemove(): void }) {
  const openLibrary = useApp((s) => s.openLibrary);
  return (
    <div className="lib-row">
      <KindIcon kind={item.kind} />
      <div className="lib-text">
        <div className="lib-name">
          {item.name} <span className="lib-version">{item.version}</span>
        </div>
        <div className="lib-about">{item.description}</div>
        <div className="lib-facts">
          <span>{item.holds}</span>
          <span>{item.builtin ? 'Ships with Robot Studio' : `From ${host(item.source ?? '')}`}</span>
          {item.license && <span title={item.license}>Licence: {item.license.length > 46 ? `${item.license.slice(0, 44)}…` : item.license}</span>}
        </div>
      </div>
      <button className="btn sm" title="Look through its groups and parts, each in 3D and as its drawing" onClick={() => openLibrary(item.id)}>
        <BookOpen size={13} /> Look through
      </button>
      {!item.builtin && (
        <button className="btn sm danger" disabled={busy} title="Take this library out. Projects keep the parts they use." onClick={onRemove}>
          <Trash2 size={13} /> Remove
        </button>
      )}
    </div>
  );
}

/** A library a source offers, with the one button that adds it. */
function Offer({ offer, busy, onInstall }: { offer: LibraryOffer; busy: boolean; onInstall(): void }) {
  return (
    <div className="lib-row">
      <KindIcon kind={offer.kind} />
      <div className="lib-text">
        <div className="lib-name">
          {offer.name} <span className="lib-version">{offer.version}</span>
        </div>
        <div className="lib-about">{offer.description}</div>
      </div>
      {offer.state === 'new' || offer.state === 'update' ? (
        <button className="btn sm primary" disabled={busy} title={offer.state === 'update' ? 'Bring it up to this version' : 'Download it, check it and add it to Robot Studio'} onClick={onInstall}>
          {busy ? <RefreshCw size={13} className="spin" /> : <Download size={13} />} {offer.state === 'update' ? 'Update' : 'Add'}
        </button>
      ) : (
        <span className="lib-done">
          <Check size={13} /> {offer.state === 'builtin' ? 'Built in' : 'Added'}
        </span>
      )}
    </div>
  );
}

/**
 * The libraries of standard parts (brief 148): the packages in effect — the ones that ship with
 * the app and the ones that were added — and the sources more can be added from, with one
 * click each. A source is the address of an index of libraries; only a person adds one.
 */
export function LibrariesDialog() {
  const open = useApp((s) => s.librariesDialog);
  const setOpen = useApp((s) => s.setLibrariesDialog);
  if (!open) return null;
  return (
    <div className="backdrop" onMouseDown={() => setOpen(false)}>
      <div className="dialog libraries-dialog" role="dialog" aria-label="Libraries" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <Library size={17} />
          <h2>Libraries</h2>
          <span className="grow" />
          <button className="icon-btn" title="Close (Esc)" onClick={() => setOpen(false)}>
            <X size={16} />
          </button>
        </div>
        <div className="dialog-body">
          <LibrariesBody />
        </div>
      </div>
    </div>
  );
}

/** The libraries in effect and the sources of more: the dialog's body, and a page of Settings (brief 180). Showing it reads the sources again. */
export function LibrariesBody() {
  const libraries = useApp((s) => s.libraries);
  const toast = useApp((s) => s.toast);
  const [address, setAddress] = useState('');
  /** What is being fetched or changed: a key per button, so only that one waits. */
  const [busy, setBusy] = useState<string | null>(null);

  // Showing the libraries reads the sources again: what they offer may have changed.
  useEffect(() => {
    void request('library.state', { refresh: true });
  }, []);

  if (!libraries) return null;

  const run = async (key: string, work: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await work();
    } finally {
      setBusy(null);
    }
  };
  const addSource = () =>
    run('source', async () => {
      const added = await request<LibrarySource>('library.addSource', { url: address });
      if (added) setAddress('');
    });
  const install = (source: LibrarySource, offer: LibraryOffer) =>
    run(`${source.url} ${offer.id}`, async () => {
      const done = await request<LibrarySummary>('library.install', { url: source.url, id: offer.id });
      if (done) toast('info', `${done.name} ${done.version} added: ${done.holds}.`);
    });

  return (
    <>
          <p>Standard parts come in libraries: a bearing is found by the code printed on it, a screw by its standard and size, a resistor by its value and package. The ones below ship with Robot Studio; more are added from an address where libraries are published.</p>

          <h4>In Robot Studio</h4>
          <div className="lib-list">
            {libraries.installed.map((item) => (
              <Installed key={item.id} item={item} busy={busy !== null} onRemove={() => void run(`remove ${item.id}`, () => request('library.remove', { id: item.id }))} />
            ))}
          </div>
          {libraries.problems.map((problem) => (
            <div key={problem} className="lib-problem">
              A library that was added before could not be used: {problem}
            </div>
          ))}

          <h4>More libraries</h4>
          {libraries.sources.length === 0 && <div className="lib-empty">No source yet. A source is the address of a list of libraries — add one below, and its libraries appear here with a button to add each.</div>}
          {libraries.sources.map((source) => (
            <div key={source.url} className="lib-source">
              <div className="lib-source-head">
                <Globe size={14} />
                <div className="lib-text">
                  <div className="lib-name">{source.name ?? host(source.url)}</div>
                  <div className="lib-url" title={source.url}>
                    {source.url}
                  </div>
                </div>
                <button className="icon-btn sm" title="Read this source again" disabled={busy !== null} onClick={() => void run(`refresh ${source.url}`, () => request('library.state', { refresh: true }))}>
                  <RefreshCw size={13} className={busy === `refresh ${source.url}` ? 'spin' : ''} />
                </button>
                <button className="icon-btn sm" title="Forget this source. The libraries added from it stay." disabled={busy !== null} onClick={() => void run(`forget ${source.url}`, () => request('library.removeSource', { url: source.url }))}>
                  <Trash2 size={13} />
                </button>
              </div>
              {source.error && <div className="lib-problem">It could not be read: {source.error}</div>}
              {!source.error && !source.offers && <div className="lib-empty">Reading…</div>}
              {source.offers?.length === 0 && <div className="lib-empty">This source lists no libraries.</div>}
              {source.offers && source.offers.length > 0 && (
                <div className="lib-list">
                  {source.offers.map((offer) => (
                    <Offer key={offer.id} offer={offer} busy={busy === `${source.url} ${offer.id}`} onInstall={() => void install(source, offer)} />
                  ))}
                </div>
              )}
            </div>
          ))}

          <form
            className="lib-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (address.trim()) void addSource();
            }}
          >
            <input className="input" value={address} placeholder="https://… the address of a library index" spellCheck={false} onChange={(e) => setAddress(e.target.value)} />
            <button className="btn" type="submit" disabled={!address.trim() || busy !== null}>
              {busy === 'source' ? <RefreshCw size={13} className="spin" /> : <Plus size={14} />} Add source
            </button>
          </form>
          <p className="lib-hint">The address of an index.json, of the folder it is in, or of a GitHub repository. A library is data, not a program: it is checked — its form, and every part it makes — before it is used.</p>
    </>
  );
}
