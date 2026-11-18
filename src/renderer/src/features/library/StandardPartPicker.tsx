import { Check } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { FAMILIES, type FamilyId, type StdFamily, type StdTechnology } from '@core/library/electrical';
import { parseStandardId, standardModule, standardPart, standardPictureUrl, type StandardSpec } from '@core/library/standard';
import { formatValue, nearestStandard, parseValue, type SeriesName } from '@core/library/values';
import { symbolLayout } from '@core/schematic';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';
import { FootprintPreview } from '@/features/library/FootprintPreview';
import '@/features/library/library.css';

/** What a technology opens on: a value everybody knows, so the picker never starts empty. Only a convenience of the form. */
const TYPICAL: Record<string, string> = { 'resistor.chip': '10k', 'resistor.axial': '10k', 'capacitor.mlcc': '100n', 'capacitor.tantalum': '10u', 'capacitor.elec-smd': '100u', 'capacitor.elec-radial': '100u', 'capacitor.disc': '100p', 'capacitor.tantalum-radial': '10u', 'inductor.chip': '10u', 'inductor.power': '10u', 'inductor.axial': '100u', 'inductor.radial': '100u' };
const typical = (family: StdFamily, technology: StdTechnology) => TYPICAL[`${family.family}.${technology.id}`] ?? formatValue(technology.values.min * 1000, family.quantity.unit);
const usualPackage = (technology: StdTechnology) => (technology.packages.find((pkg) => pkg.id === '0603') ?? technology.packages[Math.min(1, technology.packages.length - 1)]).id;
// A ceramic is usually bought for 50 V; a polarised capacitor of an ordinary size for 16 or 25 V.
const usualVoltage = (voltages: number[] | undefined, polarized = false) => voltages && ((polarized ? [25, 16] : [50, 25, 16]).find((volts) => voltages.includes(volts)) ?? voltages[0]);
/** The kinds stand in two columns, by how they are mounted: every family has both. */
const MOUNTS = [['smd', 'Surface-mount'], ['tht', 'Through-hole']] as const;

/** Under its family's tab a kind needs no family word: "Tantalum chip", not "Tantalum chip capacitor". */
function kindTitle(family: StdFamily, technology: StdTechnology): string {
  const bare = (text: string) => text.split(',')[0].replace(new RegExp(`\\s*\\b${family.name}\\b`, 'i'), '').trim();
  return bare(technology.name) || bare(technology.subcategory) || technology.name;
}

interface Choice { family: FamilyId; technology: string; package: string; value: string; tolerance?: number; voltage?: number; dielectric?: string }

function startOf(family: StdFamily, technology: StdTechnology): Choice {
  const dielectric = technology.dielectrics?.[0];
  return { family: family.family, technology: technology.id, package: usualPackage(technology), value: typical(family, technology), voltage: usualVoltage(dielectric?.voltages ?? technology.voltages, technology.polarized), dielectric: dielectric?.id };
}

/** The choice a standard part's id names, so that the picker opens on the part as it is ("Change value…", brief 166). */
function choiceOfId(id: string | undefined, family: FamilyId): Choice | undefined {
  const part = id ? parseStandardId(id) : null;
  if (!part || part.spec.family !== family) return undefined;
  const value = formatValue(part.spec.value, part.family.quantity.unit).replace(' ', '').replace(/[ΩFH]$/, '');
  return { family, technology: part.technology.id, package: part.spec.package, value, tolerance: part.spec.tolerance, voltage: part.spec.voltage, dielectric: part.spec.dielectric };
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
 * Chooses a standard board component of one family (brief 134; laid out by brief 140): what kind of part —
 * each with its picture, surface-mount and through-hole side by side — its package, then its value and rating.
 * What is chosen is shown as it will be: its picture, its schematic symbol and its footprint to scale. What was
 * chosen in a family is kept while another family is looked at. `onChange` gets the module id, or null while the
 * choice names no part.
 */
export function StandardPartPicker({ family: familyId, initial, onChange }: { family: FamilyId; initial?: string; onChange(moduleId: string | null): void }) {
  const family = FAMILIES.find((item) => item.family === familyId)!;
  const [choices, setChoices] = useState<Partial<Record<FamilyId, Choice>>>(() => { const start = choiceOfId(initial, familyId); return start ? { [familyId]: start } : {}; });
  const choice = choices[familyId] ?? startOf(family, family.technologies[0]);
  const technology = family.technologies.find((item) => item.id === choice.technology)!;
  const dielectric = technology.dielectrics?.find((item) => item.id === choice.dielectric);
  const tolerances = dielectric?.tolerances ?? technology.tolerances, voltages = dielectric?.voltages ?? technology.voltages;
  const unit = family.quantity.unit;
  const result = useMemo(() => resolve(choice, technology, unit), [choice, technology, unit]);
  const moduleId = result.def?.id ?? null;
  useEffect(() => onChange(moduleId), [moduleId]);
  const put = (next: Choice) => setChoices((all) => ({ ...all, [familyId]: next }));
  const set = (patch: Partial<Choice>) => put({ ...choice, ...patch });
  // One picture per kind of part: a usual part of it, so the kinds are told apart by how they look.
  const faces = useMemo(() => Object.fromEntries(family.technologies.map((item) => {
    const start = startOf(family, item), value = parseValue(start.value);
    try { return [item.id, standardPictureUrl(standardPart({ family: family.family, package: start.package, value: value ?? 0, voltage: start.voltage, dielectric: start.dielectric }).id) ?? '']; } catch { return [item.id, '']; }
  })), [family]);
  const picture = result.def ? standardPictureUrl(result.def.id) : undefined;
  const layout = result.def && symbolLayout(result.def);
  const kindsLabel = useId();
  // The value and its ratings stand on four columns, so that they meet the middle line of the kinds' two.
  const ratings = (technology.dielectrics ? 1 : 0) + (voltages ? 1 : 0) + 1;
  const rating = `std-field${ratings === 1 ? ' wide' : ''}`;

  return <div className="std-picker">
    <div className="std-field">
      <span className="std-label" id={kindsLabel}>Kind</span>
      <div className="std-kinds" role="radiogroup" aria-labelledby={kindsLabel}>{MOUNTS.map(([mount, label]) => {
        const kinds = family.technologies.filter((item) => item.mount === mount);
        return kinds.length > 0 && <div className="std-kind-column" key={mount}>
          <span className="std-sub">{label}</span>
          {kinds.map((item) => <button type="button" role="radio" key={item.id} aria-checked={item.id === technology.id} className={`std-kind ${item.id === technology.id ? 'active' : ''}`} title={`${item.name}. ${item.summary}${item.polarity ? ` ${item.polarity}` : ''}`} onClick={() => put(startOf(family, item))}>
            {faces[item.id] && <img src={faces[item.id]} alt="" width={56} height={42} />}
            <span><b>{kindTitle(family, item)}</b><small>{item.packages.length} sizes{item.polarized ? ' · polarised' : ''}</small></span>
            {item.id === technology.id && <span className="std-tick" aria-hidden="true"><Check size={10} strokeWidth={3.5} /></span>}
          </button>)}
        </div>;
      })}</div>
      <p className="std-what">{technology.summary}</p>
    </div>

    <div className="std-field"><span className="std-label">Package</span><div className="std-packages" role="radiogroup" aria-label="Package">{technology.packages.map((pkg) => <button type="button" role="radio" key={pkg.id} aria-checked={pkg.id === choice.package} className={`chip ${pkg.id === choice.package ? 'active' : ''}`} title={`${pkg.name} · ${pkg.footprint}`} onClick={() => set({ package: pkg.id })}>{pkg.label}</button>)}</div></div>

    <div className="std-values">
      <div className={`std-field${ratings < 3 ? ' wide' : ''}`}><label htmlFor="std-value">{family.quantity.name}</label><input id="std-value" data-autofocus autoComplete="off" spellCheck={false} value={choice.value} placeholder={typical(family, technology)} onChange={(event) => set({ value: event.target.value })} /></div>
      {technology.dielectrics && <div className={rating}><label htmlFor="std-dielectric">Dielectric</label><select id="std-dielectric" value={choice.dielectric} title={dielectric?.note} onChange={(event) => { const next = technology.dielectrics!.find((item) => item.id === event.target.value)!; set({ dielectric: next.id, tolerance: undefined, voltage: next.voltages.includes(choice.voltage ?? -1) ? choice.voltage : usualVoltage(next.voltages) }); }}>{technology.dielectrics.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
      {voltages && <div className={rating}><label htmlFor="std-voltage">Rated voltage</label><select id="std-voltage" value={choice.voltage} onChange={(event) => set({ voltage: Number(event.target.value) })}>{voltages.map((volts) => <option key={volts} value={volts}>{volts} V</option>)}</select></div>}
      <div className={rating}><label htmlFor="std-tolerance">Tolerance</label><select id="std-tolerance" value={choice.tolerance ?? tolerances[0]} disabled={tolerances.length < 2} onChange={(event) => set({ tolerance: Number(event.target.value) })}>{tolerances.map((percent) => <option key={percent} value={percent}>±{percent} %</option>)}</select></div>
    </div>

    {result.def && layout ? <div className="std-preview">
      <div className="std-preview-head"><strong>{result.def.name}</strong><span className="std-tag">{technology.mount === 'smd' ? 'Surface-mount' : 'Through-hole'}</span></div>
      <div className="std-preview-art">
        <figure><div className="std-tile std-tile-picture">{picture && <img src={picture} alt="" width={128} height={96} />}</div><figcaption>As it looks</figcaption></figure>
        <figure><div className="std-tile std-tile-symbol"><svg viewBox={`0 -6 ${layout.width} ${layout.height + 12}`} aria-hidden="true"><SymbolDrawing primitives={layout.primitives} /></svg></div><figcaption>Symbol</figcaption></figure>
        <figure><div className="std-tile std-tile-footprint"><FootprintPreview def={result.def} /></div><figcaption>Footprint</figcaption></figure>
      </div>
      <dl>
        {result.part.pkg.ratings?.power_W !== undefined && <><dt>Rated</dt><dd>{result.part.pkg.ratings.power_W} W{result.part.pkg.ratings.max_working_V ? ` · ${result.part.pkg.ratings.max_working_V} V max` : ''}</dd></>}
        {technology.polarity && <><dt>Polarity</dt><dd>Pin 1 is +. {technology.polarity}</dd></>}
        <dt>Footprint</dt><dd>{result.part.pkg.footprint}</dd>
        {dielectric && <><dt>Dielectric</dt><dd>{dielectric.note}</dd></>}
      </dl>
    </div> : <div className="std-problem" role="status">
      <span>{result.error}</span>
      {!!result.near?.length && <span className="std-near">{result.near.map((near) => <button type="button" key={near} className="chip" onClick={() => set({ value: formatValue(near, unit).replace(' ', '').replace(/[ΩFH]$/, '') })}>{formatValue(near, unit)}</button>)}</span>}
    </div>}
  </div>;
}
