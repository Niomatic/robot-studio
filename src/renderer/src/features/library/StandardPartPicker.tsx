import { useEffect, useMemo, useState } from 'react';
import { FAMILIES, type FamilyId, type StdFamily, type StdTechnology } from '@core/library/electrical';
import { standardModule, standardPart, standardPictureUrl, type StandardSpec } from '@core/library/standard';
import { formatValue, nearestStandard, parseValue, type SeriesName } from '@core/library/values';
import { symbolLayout } from '@core/schematic';
import { symbolGraphic } from '@core/symbols';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';
import { FootprintPreview } from '@/features/library/FootprintPreview';
import '@/features/library/library.css';

/** What a technology opens on: a value everybody knows, so the picker never starts empty. Only a convenience of the form. */
const TYPICAL: Record<string, string> = { 'resistor.chip': '10k', 'resistor.axial': '10k', 'capacitor.mlcc': '100n', 'capacitor.tantalum': '10u', 'capacitor.elec-smd': '100u', 'capacitor.elec-radial': '100u', 'capacitor.disc': '100p', 'capacitor.tantalum-radial': '10u', 'inductor.chip': '10u', 'inductor.power': '10u', 'inductor.axial': '100u', 'inductor.radial': '100u' };
const typical = (family: StdFamily, technology: StdTechnology) => TYPICAL[`${family.family}.${technology.id}`] ?? formatValue(technology.values.min * 1000, family.quantity.unit);
const usualPackage = (technology: StdTechnology) => (technology.packages.find((pkg) => pkg.id === '0603') ?? technology.packages[Math.min(1, technology.packages.length - 1)]).id;
// A ceramic is usually bought for 50 V; a polarised capacitor of an ordinary size for 16 or 25 V.
const usualVoltage = (voltages: number[] | undefined, polarized = false) => voltages && ((polarized ? [25, 16] : [50, 25, 16]).find((volts) => voltages.includes(volts)) ?? voltages[0]);

interface Choice { family: FamilyId; technology: string; package: string; value: string; tolerance?: number; voltage?: number; dielectric?: string }

function startOf(family: StdFamily, technology: StdTechnology): Choice {
  const dielectric = technology.dielectrics?.[0];
  return { family: family.family, technology: technology.id, package: usualPackage(technology), value: typical(family, technology), voltage: usualVoltage(dielectric?.voltages ?? technology.voltages, technology.polarized), dielectric: dielectric?.id };
}

/** The part a choice names, or why it names none — and, for a value that is not standard, the ones beside it. */
function resolve(choice: Choice, technology: StdTechnology, unit: string) {
  const value = parseValue(choice.value);
  if (value === null) return { error: choice.value.trim() ? `"${choice.value}" is not a value. Write it like 10k, 4k7, 100n or 2u2.` : 'Give a value.', near: [] as number[] };
  const spec: StandardSpec = { family: choice.family, package: choice.package, value, tolerance: choice.tolerance, voltage: choice.voltage, dielectric: choice.dielectric };
  try {
    const part = standardPart(spec);
    return { part, def: standardModule(part.id)! };
  } catch (e) {
    const dielectric = technology.dielectrics?.find((item) => item.id === choice.dielectric);
    const listed = technology.values.series, tolerance = choice.tolerance ?? (dielectric?.tolerances ?? technology.tolerances)[0];
    const series: SeriesName[] = dielectric?.series ?? (Array.isArray(listed) ? listed : listed[String(tolerance)] ?? Object.values(listed)[0]);
    const inRange = value >= technology.values.min && value <= technology.values.max;
    return { error: (e as Error).message, near: inRange ? nearestStandard(value, series).filter((near) => near !== value) : [], unit };
  }
}

/**
 * Chooses a standard board component (brief 134): the family, what kind of part and in which package — each
 * kind with its picture — then its value and rating. What is chosen is shown as it will be: its picture,
 * its schematic symbol and its footprint to scale. `onChange` gets the module id, or null while the choice names no part.
 */
export function StandardPartPicker({ onChange }: { onChange(moduleId: string | null): void }) {
  const [choice, setChoice] = useState<Choice>(() => startOf(FAMILIES[0], FAMILIES[0].technologies[0]));
  const family = FAMILIES.find((item) => item.family === choice.family)!;
  const technology = family.technologies.find((item) => item.id === choice.technology)!;
  const dielectric = technology.dielectrics?.find((item) => item.id === choice.dielectric);
  const tolerances = dielectric?.tolerances ?? technology.tolerances, voltages = dielectric?.voltages ?? technology.voltages;
  const unit = family.quantity.unit;
  const result = useMemo(() => resolve(choice, technology, unit), [choice, technology, unit]);
  const moduleId = result.def?.id ?? null;
  useEffect(() => onChange(moduleId), [moduleId]);
  const set = (patch: Partial<Choice>) => setChoice((now) => ({ ...now, ...patch }));
  // One picture per kind of part: a usual part of it, so the kinds are told apart by how they look.
  const faces = useMemo(() => Object.fromEntries(family.technologies.map((item) => {
    const start = startOf(family, item), value = parseValue(start.value);
    try { return [item.id, standardPictureUrl(standardPart({ family: family.family, package: start.package, value: value ?? 0, voltage: start.voltage, dielectric: start.dielectric }).id) ?? '']; } catch { return [item.id, '']; }
  })), [family]);
  const picture = result.def ? standardPictureUrl(result.def.id) : undefined;
  const layout = result.def && symbolLayout(result.def);

  return <div className="std-picker">
    <div className="std-families" role="tablist" aria-label="Family">{FAMILIES.map((item) => {
      const graphic = symbolGraphic(item.technologies[0].symbol);
      return <button type="button" role="tab" key={item.family} aria-selected={item.family === family.family} className={item.family === family.family ? 'active' : ''} onClick={() => setChoice(startOf(item, item.technologies[0]))}>
        <svg viewBox={`20 -2 40 ${graphic.height + 4}`} aria-hidden="true"><SymbolDrawing primitives={graphic.primitives} /></svg>{item.plural}
      </button>;
    })}</div>

    <div className="std-kinds" role="radiogroup" aria-label="Kind of part">{family.technologies.map((item) => <button type="button" role="radio" key={item.id} aria-checked={item.id === technology.id} className={`std-kind ${item.id === technology.id ? 'active' : ''}`} title={`${item.summary}${item.polarity ? ` ${item.polarity}` : ''}`} onClick={() => setChoice(startOf(family, item))}>
      {faces[item.id] && <img src={faces[item.id]} alt="" width={64} height={48} />}
      <span><b>{item.name.split(',')[0]}</b><small>{item.mount === 'smd' ? 'Surface-mount' : 'Through-hole'}{item.polarized ? ' · polarised' : ''}</small></span>
    </button>)}</div>

    <div className="std-field"><label>Package</label><div className="std-packages" role="radiogroup" aria-label="Package">{technology.packages.map((pkg) => <button type="button" role="radio" key={pkg.id} aria-checked={pkg.id === choice.package} className={`chip ${pkg.id === choice.package ? 'active' : ''}`} title={`${pkg.name} · ${pkg.footprint}`} onClick={() => set({ package: pkg.id })}>{pkg.label}</button>)}</div></div>

    <div className="std-values">
      <div className="std-field"><label htmlFor="std-value">{family.quantity.name}</label><input id="std-value" data-autofocus autoComplete="off" spellCheck={false} value={choice.value} placeholder={typical(family, technology)} onChange={(event) => set({ value: event.target.value })} /></div>
      {technology.dielectrics && <div className="std-field"><label htmlFor="std-dielectric">Dielectric</label><select id="std-dielectric" value={choice.dielectric} title={dielectric?.note} onChange={(event) => { const next = technology.dielectrics!.find((item) => item.id === event.target.value)!; set({ dielectric: next.id, tolerance: undefined, voltage: next.voltages.includes(choice.voltage ?? -1) ? choice.voltage : usualVoltage(next.voltages) }); }}>{technology.dielectrics.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
      {voltages && <div className="std-field"><label htmlFor="std-voltage">Rated voltage</label><select id="std-voltage" value={choice.voltage} onChange={(event) => set({ voltage: Number(event.target.value) })}>{voltages.map((volts) => <option key={volts} value={volts}>{volts} V</option>)}</select></div>}
      <div className="std-field"><label htmlFor="std-tolerance">Tolerance</label><select id="std-tolerance" value={choice.tolerance ?? tolerances[0]} disabled={tolerances.length < 2} onChange={(event) => set({ tolerance: Number(event.target.value) })}>{tolerances.map((percent) => <option key={percent} value={percent}>±{percent} %</option>)}</select></div>
    </div>

    {result.def && layout ? <div className="std-preview">
      <div className="std-preview-art">
        <figure>{picture && <img src={picture} alt="" width={120} height={90} />}<figcaption>As it looks</figcaption></figure>
        <figure><svg className="std-preview-symbol" viewBox={`0 -6 ${layout.width} ${layout.height + 12}`} aria-hidden="true"><SymbolDrawing primitives={layout.primitives} /></svg><figcaption>Symbol</figcaption></figure>
        <figure><FootprintPreview def={result.def} /><figcaption>Footprint</figcaption></figure>
      </div>
      <dl>
        <dt>Part</dt><dd><strong>{result.def.name}</strong></dd>
        {result.part.pkg.ratings?.power_W !== undefined && <><dt>Rated</dt><dd>{result.part.pkg.ratings.power_W} W{result.part.pkg.ratings.max_working_V ? ` · ${result.part.pkg.ratings.max_working_V} V max` : ''}</dd></>}
        {technology.polarity && <><dt>Polarity</dt><dd>Pin 1 is +. {technology.polarity}</dd></>}
        <dt>Footprint</dt><dd>{result.part.pkg.footprint} · {technology.mount === 'smd' ? 'surface-mount' : 'through-hole'}</dd>
        {dielectric && <><dt>Dielectric</dt><dd>{dielectric.note}</dd></>}
      </dl>
    </div> : <div className="std-problem" role="status">
      <span>{result.error}</span>
      {!!result.near?.length && <span className="std-near">{result.near.map((near) => <button type="button" key={near} className="chip" onClick={() => set({ value: formatValue(near, unit).replace(' ', '').replace(/[ΩFH]$/, '') })}>{formatValue(near, unit)}</button>)}</span>}
    </div>}
  </div>;
}
