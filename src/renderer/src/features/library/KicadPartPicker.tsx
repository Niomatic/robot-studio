import { Check, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { symbolLayout } from '@core/schematic';
import type { ModuleDef } from '@core/types';
import { client } from '@/state/api';
import { FootprintPreview } from '@/features/library/FootprintPreview';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';
import '@/features/library/library.css';

/** One symbol of KiCad's libraries as the server's index knows it. */
interface Entry { library: string; name: string; description: string; footprint: string }
interface Details { symbol: { description: string; datasheet: string; units: number; pins: number; footprint: string }; footprints: string[]; more: number }

/** What the dialog adds: a symbol of KiCad's libraries and the footprint chosen for it (null: none). */
export interface KicadChoice { library: string; name: string; footprint: string | null }

const NONE = '';

/** Asks the server, and forgets the answer when what it was asked for has changed meanwhile. */
function useAnswer<T>(method: string, params: Record<string, unknown> | null, delay = 0): { answer: T | null; problem: string; waiting: boolean } {
  const [state, setState] = useState<{ answer: T | null; problem: string; waiting: boolean }>({ answer: null, problem: '', waiting: false });
  const key = params && JSON.stringify(params);
  useEffect(() => {
    if (!key) { setState({ answer: null, problem: '', waiting: false }); return; }
    let live = true;
    setState({ answer: null, problem: '', waiting: true });
    const timer = window.setTimeout(() => {
      client.call<T>(method, JSON.parse(key))
        .then((answer) => live && setState({ answer, problem: '', waiting: false }))
        .catch((error: Error) => live && setState({ answer: null, problem: error.message, waiting: false }));
    }, delay);
    return () => { live = false; window.clearTimeout(timer); };
  }, [method, key, delay]);
  return state;
}

/**
 * A part of KiCad's own libraries (brief 166, S3d): searched by name, description and keywords; the symbol picked, with its
 * footprint chosen among those KiCad gives it; shown as the studio will draw it before it is added.
 */
export function KicadPartPicker({ onChange }: { onChange(choice: KicadChoice | null): void }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Entry | null>(null);
  const [footprint, setFootprint] = useState<string | undefined>(undefined);
  const words = query.trim();
  const search = useAnswer<{ total: number; symbols: Entry[] }>('kicad.symbols.search', words.length >= 2 ? { query: words, limit: 80 } : null, 220);
  const details = useAnswer<Details>('kicad.symbols.details', picked && { library: picked.library, name: picked.name });
  // The footprint KiCad gives the symbol, else the first its filters allow, until another is chosen.
  const chosen = footprint ?? details.answer?.footprints[0] ?? NONE;
  const preview = useAnswer<{ module: ModuleDef; warnings: string[] }>('kicad.symbols.preview', picked && details.answer && { library: picked.library, name: picked.name, footprint: chosen || null });
  const def = preview.answer?.module;
  useEffect(() => onChange(picked && def ? { library: picked.library, name: picked.name, footprint: chosen || null } : null), [def]);
  const pick = (entry: Entry) => { setPicked(entry); setFootprint(undefined); };
  const layout = def && symbolLayout(def);
  const symbol = details.answer?.symbol;

  return (
    <div className="std-picker kicad-picker">
      <div className="std-field">
        <label htmlFor="kicad-search">Search KiCad’s libraries</label>
        <div className="kicad-search"><Search size={15} /><input id="kicad-search" data-autofocus autoComplete="off" spellCheck={false} placeholder="ATmega328, LDO 3.3V, CAN transceiver, op amp dual…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <div className="kicad-results" role="listbox" aria-label="KiCad symbols">
          {search.answer?.symbols.map((entry) => {
            const on = picked?.library === entry.library && picked.name === entry.name;
            return <button type="button" role="option" aria-selected={on} key={`${entry.library}:${entry.name}`} className={`kicad-result${on ? ' active' : ''}`} onClick={() => pick(entry)}>
              <span><b>{entry.name}</b><small>{entry.library}</small></span>
              <em>{entry.description || 'No description'}</em>
              {on && <Check size={14} className="kicad-tick" />}
            </button>;
          })}
          {search.waiting && <p className="kicad-note">Searching… The first search reads KiCad’s libraries, a few seconds.</p>}
          {!search.waiting && search.problem && <p className="kicad-note">{search.problem}</p>}
          {!search.waiting && search.answer && !search.answer.total && <p className="kicad-note">No symbol of KiCad’s holds every word of “{words}”.</p>}
          {!search.waiting && !search.answer && !search.problem && <p className="kicad-note">Type two letters or more: a part number, a kind of chip, words of its description. Every word must match.</p>}
          {!!search.answer && search.answer.total > search.answer.symbols.length && <p className="kicad-note">{search.answer.symbols.length} of {search.answer.total.toLocaleString()} shown: add a word to narrow them.</p>}
        </div>
      </div>
      {picked && details.answer && <div className="std-field">
        <label htmlFor="kicad-footprint">Footprint</label>
        <select id="kicad-footprint" value={chosen} onChange={(event) => setFootprint(event.target.value)}>
          {details.answer.footprints.map((name) => <option key={name} value={name}>{name}{name === symbol?.footprint ? ' (its own)' : ''}</option>)}
          <option value={NONE}>No footprint: on the schematic only</option>
        </select>
        {!!details.answer.more && <small className="kicad-note">The {details.answer.footprints.length} likeliest of {details.answer.footprints.length + details.answer.more} its filters allow.</small>}
      </div>}
      {picked && (details.problem || preview.problem) && <div className="std-problem">{details.problem || preview.problem}</div>}
      {picked && def && layout && <div className="std-preview">
        <div className="std-preview-head"><strong>{picked.name}</strong><span className="std-tag">{picked.library}</span></div>
        <div className="std-preview-art kicad-preview-art">
          <figure><div className="std-tile std-tile-symbol"><svg viewBox={`-30 -8 ${layout.width + 60} ${layout.height + 16}`} aria-hidden="true"><SymbolDrawing primitives={layout.primitives} /></svg></div><figcaption>Symbol, as the sheet will draw it</figcaption></figure>
          <figure><div className="std-tile std-tile-footprint">{def.footprint ? <FootprintPreview def={def} /> : <span className="kicad-note">No footprint</span>}</div><figcaption>{def.footprint ? `${def.footprint.pads?.length ?? 0} pads, to scale` : 'Footprint'}</figcaption></figure>
        </div>
        <dl>
          {symbol?.description && <><dt>What it is</dt><dd>{symbol.description}</dd></>}
          <dt>Pins</dt><dd>{symbol?.pins}{symbol && symbol.units > 1 ? ` · ${symbol.units} units of one chip, drawn as one box: each pin says its unit (A, B…)` : ''}</dd>
          {symbol?.datasheet && /^https?:\/\//.test(symbol.datasheet) && <><dt>Datasheet</dt><dd><a href={symbol.datasheet} target="_blank" rel="noreferrer">{symbol.datasheet}</a></dd></>}
          {!!preview.answer?.warnings.length && <><dt>Note</dt><dd>{preview.answer.warnings.join(' ')}</dd></>}
        </dl>
      </div>}
      {picked && !def && !details.problem && !preview.problem && <p className="kicad-note">Reading {picked.name}…</p>}
    </div>
  );
}
