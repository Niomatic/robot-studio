import { useState } from 'react';
import type { PcbPad } from '@core/pcb';
import { PAD_MASK_RANGE, PAD_PASTE_RANGE, padOverrideWords, type PcbPadOverride } from '@core/pcbPadOverrides';
import type { PcbUnits } from '@core/pcbUnits';
import type { Project } from '@core/types';
import { dispatch } from '@/state/store';
import { Block } from '@/features/details/blocks';
import { BoardLengthInput } from '../dialogs/BoardLengthInput';

interface Props { project: Project; boardId: string; partId: string; pads: PcbPad[]; /** Lands whose footprint gives no paste (a test pad). */ bare: ReadonlySet<string>; pick: string | null; setPick(pad: string | null): void; units: PcbUnits }

type MaskMode = 'board' | 'expand' | 'covered';
type PasteMode = 'full' | 'margin' | 'none';
/** What a pad has of its own: a footprint's lack of paste is the footprint's, not the pad's. */
export const padOwn = (pad: PcbPad, bare: ReadonlySet<string>): PcbPadOverride => ({ ...(pad.mask !== undefined ? { mask: pad.mask } : {}), ...(pad.paste !== undefined && !bare.has(pad.number) ? { paste: pad.paste } : {}) });

/**
 * A pad's own solder mask and paste (brief 159), as Altium's pad properties: the opening's expansion or the pad covered,
 * the stencil's margin or no paste. For one pad, or every pad of the part; one Undo step.
 */
export function PadMaskPaste({ project, boardId, partId, pads, bare, pick, setPick, units }: Props) {
  const own = (pad: PcbPad) => padOwn(pad, bare);
  const chosen = pick === null ? pads : pads.filter((pad) => pad.number === pick);
  const lands = chosen.filter((pad) => pad.drill === 0 && !bare.has(pad.number));
  // The form starts from what the chosen pads share; pads that differ start from the board's.
  const same = chosen.length > 0 && chosen.every((pad) => JSON.stringify(own(pad)) === JSON.stringify(own(chosen[0])));
  const start = same ? own(chosen[0]) : {};
  return <Block title="Solder mask & paste" right={pick === null ? `All ${pads.length} pads` : `Pad ${pick}`}>
    <div className="pcbd-maskpaste">
      <label className="pcb-field"><span>Pads</span><select value={pick ?? ''} onChange={(event) => setPick(event.target.value || null)}>
        <option value="">Every pad of {partId}</option>
        {pads.map((pad) => <option key={pad.key} value={pad.number}>Pad {pad.number} · {pad.pinId}</option>)}
      </select></label>
      <PadForm key={`${pick}:${JSON.stringify(chosen.map(own))}`} start={start} lands={lands.length > 0} mixedLands={lands.length > 0 && lands.length < chosen.length} units={units}
        apply={(patch) => dispatch({ type: 'pcb.pad.set', projectId: project.id, boardId, partId, ...(pick === null ? {} : { pads: [pick] }), ...patch } as never)} />
    </div>
  </Block>;
}

interface FormProps { start: PcbPadOverride; lands: boolean; mixedLands: boolean; units: PcbUnits; apply(patch: { mask: number | false | null; paste?: number | false | null }): Promise<unknown> }

function PadForm({ start, lands, mixedLands, units, apply }: FormProps) {
  const [mask, setMask] = useState<MaskMode>(start.mask === false ? 'covered' : typeof start.mask === 'number' ? 'expand' : 'board');
  const [maskBy, setMaskBy] = useState(typeof start.mask === 'number' ? start.mask : .05);
  const [paste, setPaste] = useState<PasteMode>(start.paste === false ? 'none' : typeof start.paste === 'number' ? 'margin' : 'full');
  const [pasteBy, setPasteBy] = useState(typeof start.paste === 'number' ? start.paste : -.05);
  const [busy, setBusy] = useState(false);
  const value = { mask: mask === 'board' ? null : mask === 'covered' ? false as const : maskBy, ...(lands ? { paste: paste === 'full' ? null : paste === 'none' ? false as const : pasteBy } : {}) };
  const changed = JSON.stringify(value) !== JSON.stringify({ mask: start.mask ?? null, ...(lands ? { paste: start.paste ?? null } : {}) });
  const valid = (mask !== 'expand' || (maskBy >= PAD_MASK_RANGE[0] && maskBy <= PAD_MASK_RANGE[1])) && (paste !== 'margin' || (pasteBy >= PAD_PASTE_RANGE[0] && pasteBy <= PAD_PASTE_RANGE[1]));
  const seg = <T extends string>(label: string, current: T, set: (mode: T) => void, options: [T, string, string][]) =>
    <div className="seg" role="radiogroup" aria-label={label}>{options.map(([key, name, title]) => <button type="button" key={key} role="radio" aria-checked={current === key} className={current === key ? 'on' : ''} title={title} onClick={() => set(key)}>{name}</button>)}</div>;
  return <>
    <div className="pcb-field"><span>Solder mask</span>
      {seg('Solder mask', mask, setMask, [['board', 'Board\'s', 'The opening the board\'s mask settings give every pad'], ['expand', 'Own expansion', 'The opening stands off this pad by its own margin'], ['covered', 'Covered', 'Mask over the pad: nothing to solder or probe there (tented)']])}
    </div>
    {mask === 'expand' && <label className="pcb-field"><span>Expansion past the pad · {units}</span><BoardLengthInput units={units} min={PAD_MASK_RANGE[0]} max={PAD_MASK_RANGE[1]} step={.01} value={maskBy} change={setMaskBy} /></label>}
    {lands && <div className="pcb-field"><span>Solder paste{mixedLands ? ' · surface-mount lands only' : ''}</span>
      {seg('Solder paste', paste, setPaste, [['full', 'Whole land', 'The stencil opens over the whole land'], ['margin', 'Own margin', 'The stencil aperture grows or shrinks by a margin (negative for a large thermal pad)'], ['none', 'None', 'No paste: a test pad, a pad soldered by hand, a fiducial']])}
    </div>}
    {lands && paste === 'margin' && <label className="pcb-field"><span>Paste margin · {units}</span><BoardLengthInput units={units} min={PAD_PASTE_RANGE[0]} max={PAD_PASTE_RANGE[1]} step={.01} value={pasteBy} change={setPasteBy} /></label>}
    <p className="pcb-note">{((words) => words[0].toUpperCase() + words.slice(1))(padOverrideWords(start))}. KiCad writes it into the footprint and plots it; the copper is not touched.</p>
    <div className="pcbd-actions"><button className="btn primary" disabled={!changed || !valid || busy} onClick={async () => { setBusy(true); await apply(value); setBusy(false); }}>{busy ? 'Applying…' : 'Apply'}</button></div>
  </>;
}
