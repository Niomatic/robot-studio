import { Layers, Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { PCB_MASK_COLORS, type PcbMaskColor } from '@core/pcbConfiguration';
import { COPPER_WEIGHTS, copperLayerNames, DIELECTRIC_MATERIALS, PCB_COPPER_USES, PCB_SILK_COLORS, type PcbCopperUse } from '@core/pcbStack';
import { formatPcbLength } from '@core/pcbUnits';
import type { BoardConfigurationDraft, StackupDraft } from '../boardConfigurationDraft';
import { boardLayerColor } from '../layerPresentation';
import { MASK_SWATCH, maskColorName } from '../maskColors';
import { BoardLengthInput } from './BoardLengthInput';
import { addLayerBelow, addLayerPair, copperName, editCopper, editDielectric, editMask, editSilk, removeLayer, setSingleSided, setTwoSided, stackRows, type StackRow } from './stackEdit';
import './stackEditor.css';

const INK = { white: '#f2f2ea', black: '#1d1f22', yellow: '#e6cf45' } as const;
const LAMINATE = { core: '#b9a46a', prepreg: '#d8c58f' } as const;
/** Colours a layer can be drawn in, told apart from one another in both themes. */
const LAYER_COLOURS = ['#e0564f', '#4b83e6', '#bd89e8', '#e8a33d', '#3fb39a', '#d3c84a', '#e86fb0', '#7ac74f', '#9aa3b2'] as const;
const name = (text: string) => text[0].toUpperCase() + text.slice(1);
const sameRow = (a: StackRow, b: StackRow) => a.kind === b.kind && ('side' in a ? a.side === (b as typeof a).side : a.index === (b as typeof a).index);

interface Props { draft: BoardConfigurationDraft; change(stackup: StackupDraft): void }

/**
 * Board setup's Layer stack (brief 156): the stack drawn row by row from the top silkscreen to the bottom one, each row
 * picked and edited beside it; layers added under a copper layer or as a pair, inner layers removed, the board made
 * single-sided, two-sided or multilayer. The top and the bottom copper stay.
 */
export function StackupSettings({ draft, change }: Props) {
  const stack = draft.stackup, units = draft.units, rows = stackRows(stack);
  const [picked, pick] = useState<StackRow>({ kind: 'copper', index: 0 });
  const selected = rows.find((row) => sameRow(row, picked)) ?? rows[2];
  const layers = copperLayerNames(stack.copperLayers, stack.side);
  const type = stack.copperLayers === 1 ? 'single' : stack.copperLayers === 2 ? 'two' : 'multi';
  const total = stack.thickness;
  const odd = stack.copperLayers > 1 && stack.copperLayers % 2 === 1;
  const set = (next: StackupDraft) => change(next);
  const shape = (next: 'single' | 'two' | 'multi') => {
    if (next === type) return;
    if (next === 'single') { set(setSingleSided(stack, 'top')); pick({ kind: 'copper', index: 0 }); }
    else if (next === 'two') { set(setTwoSided(stack)); pick({ kind: 'copper', index: 0 }); }
    else set(addLayerPair(stack.copperLayers === 1 ? setTwoSided(stack) : stack));
  };
  return <>
    <div className="pcb-setup-summary"><span><b>{stack.copperLayers}</b> copper layer{stack.copperLayers > 1 ? 's' : ''}</span><span><b>{formatPcbLength(total, units)}</b> total thickness</span><span><b>{stack.dielectrics.length}</b> dielectric{stack.dielectrics.length > 1 ? 's' : ''}</span><span><b>{stack.masks.top ? maskColorName(stack.masks.top.color) : 'No'}</b> top mask · <b>{stack.masks.bottom ? maskColorName(stack.masks.bottom.color) : 'no'}</b> bottom mask</span></div>
    <div className="pcb-stack-toolbar">
      <div className="seg pcb-stack-shape" role="radiogroup" aria-label="Board construction">{([['single', 'Single-sided'], ['two', 'Two layers'], ['multi', 'Multilayer']] as const).map(([key, label]) => <button type="button" role="radio" aria-checked={type === key} className={type === key ? 'on' : ''} key={key} onClick={() => shape(key)}>{label}</button>)}</div>
      {type === 'single' && <div className="seg" role="radiogroup" aria-label="Copper side">{(['top', 'bottom'] as const).map((side) => <button type="button" role="radio" aria-checked={stack.side === side} className={stack.side === side ? 'on' : ''} key={side} onClick={() => set(setSingleSided(stack, side))}>Copper on {side}</button>)}</div>}
      {type !== 'single' && <button type="button" className="btn sm" disabled={stack.copperLayers >= 10} title={stack.copperLayers >= 10 ? 'Up to 10 copper layers are built here (docs/pcb-altium-plan.md, P3 goes further)' : 'Two inner layers in the middle of the stack'} onClick={() => set(addLayerPair(stack))}><Plus size={13} />Add 2 inner layers</button>}
    </div>
    <div className="pcb-stack-editor">
      <ol className="pcb-stack-rows" aria-label="Layer stack, top to bottom">{rows.map((row) => {
        const active = sameRow(row, selected), key = row.kind + ('side' in row ? row.side : row.index);
        const info = rowInfo(stack, row, units, layers);
        return <li key={key} className={'pcb-stack-row ' + row.kind + (active ? ' active' : '') + (info.absent ? ' absent' : '')}>
          <button type="button" className="pcb-stack-pick" aria-pressed={active} onClick={() => pick(row)}>
            <i className="pcb-stack-band" style={{ background: info.color, height: info.band }} />
            <span><b>{info.title}</b><small>{info.detail}</small></span>
            <em>{info.thickness}</em>
          </button>
          {row.kind === 'copper' && row.index < stack.copper.length - 1 && type !== 'single' && <button type="button" className="icon-btn" title={'Add a copper layer under ' + info.title} aria-label={'Add a copper layer under ' + info.title} disabled={stack.copperLayers >= 10} onClick={() => { set(addLayerBelow(stack, row.index)); pick({ kind: 'copper', index: row.index + 1 }); }}><Plus size={12} /></button>}
          {row.kind === 'copper' && row.index > 0 && row.index < stack.copper.length - 1 && <button type="button" className="icon-btn" title={'Remove ' + info.title} aria-label={'Remove ' + info.title} onClick={() => { set(removeLayer(stack, row.index)); pick({ kind: 'copper', index: row.index - 1 }); }}><Minus size={12} /></button>}
        </li>;
      })}</ol>
      <section className="pcb-setup-card pcb-stack-properties" aria-label="Selected layer">{properties(stack, selected, units, set)}</section>
    </div>
    {odd && <p className="pcb-setup-callout pcb-stack-warning">An odd number of copper layers: KiCad and board houses build a single-sided board or an even count. Add or remove one more inner layer.</p>}
    <p className="pcb-setup-callout">Thicknesses are those of the finished layers; a board house confirms its own stack. Dielectric constants are the makers' figures, not a qualified impedance stack. All vias pass through every copper layer.</p>
  </>;
}

/** What a row shows: its colour, how tall its band is (thicknesses enlarged to be seen), its name, what it is, how thick. */
function rowInfo(stack: StackupDraft, row: StackRow, units: BoardConfigurationDraft['units'], layers: string[]) {
  const band = (thickness: number) => Math.round(Math.max(6, Math.min(30, 6 + thickness * 26)));
  switch (row.kind) {
    case 'silk': { const color = stack.silkscreen[row.side]; return { color: color ? INK[color] : 'transparent', band: 6, title: `${name(row.side)} silkscreen`, detail: color ? `${name(color)} ink` : 'None', thickness: '', absent: !color }; }
    case 'mask': { const mask = stack.masks[row.side]; return { color: mask ? MASK_SWATCH[mask.color] : 'transparent', band: 8, title: `${name(row.side)} solder mask`, detail: mask ? maskColorName(mask.color) : 'None — bare', thickness: mask ? formatPcbLength(mask.thickness ?? .01, units) : '', absent: !mask }; }
    case 'copper': { const layer = stack.copper[row.index], weight = COPPER_WEIGHTS.find((item) => Math.abs(item.thickness - layer.thickness) < .002); return { color: layer.color ?? boardLayerColor(layers[row.index] as never), band: 10, title: copperName(stack, row.index), detail: `${name(layer.use ?? 'signal')}${weight ? ' · ' + weight.label : ''}`, thickness: formatPcbLength(layer.thickness, units), absent: false }; }
    case 'dielectric': { const item = stack.dielectrics[row.index]; return { color: LAMINATE[item.kind ?? 'core'], band: band(item.thickness), title: `${name(item.kind ?? 'core')} · ${item.material ?? 'FR4'}`, detail: `εr ${item.epsilon ?? 4.5} · tan δ ${item.lossTangent ?? .02}`, thickness: formatPcbLength(item.thickness, units), absent: false }; }
  }
}

/** The fields of the picked layer. */
function properties(stack: StackupDraft, row: StackRow, units: BoardConfigurationDraft['units'], set: (next: StackupDraft) => void) {
  const length = (label: string, value: number, min: number, max: number, step: number, onChange: (mm: number) => void) => <label className="pcb-field"><span>{label} · {units}</span><BoardLengthInput units={units} min={min} max={max} step={step} value={value} change={(mm) => { if (Number.isFinite(mm) && mm >= min && mm <= max) onChange(mm); }} /></label>;
  switch (row.kind) {
    case 'silk': {
      const color = stack.silkscreen[row.side];
      return <><h3><Layers size={16} />{name(row.side)} silkscreen</h3>
        <div className="pcb-field"><span>Ink</span><div className="pcb-stack-chips" role="radiogroup" aria-label={`${row.side} silkscreen ink`}>{PCB_SILK_COLORS.map((item) => <button type="button" role="radio" aria-checked={color === item} className={color === item ? 'on' : ''} key={item} onClick={() => set(editSilk(stack, row.side, item))}><i style={{ background: INK[item] }} />{name(item)}</button>)}<button type="button" role="radio" aria-checked={color === null} className={color === null ? 'on' : ''} onClick={() => set(editSilk(stack, row.side, null))}>None</button></div></div>
        <p className="pcb-note">What is printed on this side: reference designators, outlines and the board's own markings (Silkscreen &amp; mask panel). None prints nothing here.</p></>;
    }
    case 'mask': {
      const mask = stack.masks[row.side];
      return <><h3><Layers size={16} />{name(row.side)} solder mask</h3>
        <div className="pcb-field"><span>Colour</span><div className="pcb-mask-colors pcb-stack-swatches" role="radiogroup" aria-label={`${row.side} solder mask colour`}>{PCB_MASK_COLORS.map((item) => <button type="button" role="radio" aria-checked={mask?.color === item} aria-label={maskColorName(item)} title={maskColorName(item)} className={mask?.color === item ? 'on' : ''} key={item} style={{ background: MASK_SWATCH[item] }} onClick={() => set(editMask(stack, row.side, { color: item as PcbMaskColor }))} />)}<button type="button" role="radio" aria-checked={!mask} className={'pcb-stack-none' + (!mask ? ' on' : '')} title="No mask: copper left bare on this side" onClick={() => set(editMask(stack, row.side, null))}>None</button></div></div>
        {mask && <div className="pcb-fields">{length('Thickness', mask.thickness ?? .01, .005, .1, .005, (thickness) => set(editMask(stack, row.side, { color: mask.color, thickness })))}</div>}
        <p className="pcb-note">Each side has its own: a board may be green on top and black underneath. Openings and via tenting are set in the Silkscreen &amp; mask panel.</p></>;
    }
    case 'copper': {
      const layer = stack.copper[row.index], color = layer.color ?? '';
      return <><h3><Layers size={16} />{copperName(stack, row.index)}</h3>
        <div className="pcb-field"><span>Copper weight</span><div className="pcb-stack-chips" role="radiogroup" aria-label="Copper weight">{COPPER_WEIGHTS.map((item) => <button type="button" role="radio" aria-checked={Math.abs(item.thickness - layer.thickness) < .002} className={Math.abs(item.thickness - layer.thickness) < .002 ? 'on' : ''} key={item.label} onClick={() => set(editCopper(stack, row.index, { thickness: item.thickness }))}>{item.label}</button>)}</div></div>
        <div className="pcb-fields">
          {length('Thickness', layer.thickness, .009, .2, .0005, (thickness) => set(editCopper(stack, row.index, { thickness })))}
          <label className="pcb-field"><span>Used for</span><select value={layer.use ?? 'signal'} onChange={(event) => set(editCopper(stack, row.index, { use: event.target.value as PcbCopperUse }))}>{PCB_COPPER_USES.map((use) => <option key={use} value={use}>{use === 'signal' ? 'Signals' : use === 'plane' ? 'Plane (power or ground)' : 'Mixed: planes and signals'}</option>)}</select></label>
        </div>
        <div className="pcb-field"><span>Shown in</span><div className="pcb-mask-colors pcb-stack-swatches" role="radiogroup" aria-label="Layer display colour"><button type="button" role="radio" aria-checked={!color} className={'pcb-stack-none' + (!color ? ' on' : '')} title="The theme's colour for this layer" onClick={() => { const { color: _color, ...rest } = layer; set({ ...stack, copper: stack.copper.map((item, i) => i === row.index ? rest : item) }); }}><i className="pcb-stack-theme" style={{ background: boardLayerColor(copperLayerNames(stack.copperLayers, stack.side)[row.index]) }} />Theme</button>{LAYER_COLOURS.map((item) => <button type="button" role="radio" aria-checked={color === item} aria-label={item} title={item} className={color === item ? 'on' : ''} key={item} style={{ background: item }} onClick={() => set(editCopper(stack, row.index, { color: item }))} />)}</div></div>
        <p className="pcb-note">The weight a board house plates the layer to, and the colour this window draws it in; the colour is not manufactured.</p></>;
    }
    case 'dielectric': {
      const item = stack.dielectrics[row.index], preset = DIELECTRIC_MATERIALS.find((entry) => entry.name === item.material);
      return <><h3><Layers size={16} />Dielectric {row.index + 1}</h3>
        <div className="pcb-field"><span>Kind</span><div className="seg" role="radiogroup" aria-label="Dielectric kind">{(['core', 'prepreg'] as const).map((kind) => <button type="button" role="radio" aria-checked={(item.kind ?? 'core') === kind} className={(item.kind ?? 'core') === kind ? 'on' : ''} key={kind} onClick={() => set(editDielectric(stack, row.index, { kind }))}>{name(kind)}</button>)}</div></div>
        <div className="pcb-fields">
          <label className="pcb-field"><span>Material</span><select value={preset ? preset.name : 'other'} onChange={(event) => { const next = DIELECTRIC_MATERIALS.find((entry) => entry.name === event.target.value); if (next) set(editDielectric(stack, row.index, { material: next.name, epsilon: next.epsilon, lossTangent: next.lossTangent })); }}>{DIELECTRIC_MATERIALS.map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}{!preset && <option value="other">{item.material}</option>}</select></label>
          {length('Thickness', item.thickness, .025, 3, .01, (thickness) => set(editDielectric(stack, row.index, { thickness })))}
          <label className="pcb-field"><span>Dielectric constant εr</span><input type="number" min={1} max={15} step={.01} value={item.epsilon ?? 4.5} onChange={(event) => { const epsilon = event.target.valueAsNumber; if (epsilon >= 1 && epsilon <= 15) set(editDielectric(stack, row.index, { epsilon })); }} /></label>
          <label className="pcb-field"><span>Loss tangent tan δ</span><input type="number" min={0} max={.1} step={.0001} value={item.lossTangent ?? .02} onChange={(event) => { const lossTangent = event.target.valueAsNumber; if (lossTangent >= 0 && lossTangent <= .1) set(editDielectric(stack, row.index, { lossTangent })); }} /></label>
        </div>
        <p className="pcb-note">A core is a cured laminate with copper on it; a prepreg bonds the cores together. The constants are the material maker's: FR4 as KiCad gives it, RO4350B and polyimide from their data sheets.</p></>;
    }
  }
}
