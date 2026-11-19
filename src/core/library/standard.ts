import type { PcbFootprint } from '../pcbFootprint';
import { SEAT_PORT } from '../mate';
import type { ModuleDef, PinDef } from '../types';
import { bodyGeometry } from './body';
import { FAMILIES, familyOf, libraryFootprint, packageOf, type FamilyId, type StdFamily, type StdPackage, type StdTechnology } from './electrical';
import { onLibraries } from './packages';
import { componentPicture, pictureUrl } from './picture';
import { formatValue, inSeries, nearestStandard, parseValue, tidy, valueCode, type SeriesName } from './values';

/**
 * Standard board components (brief 134): a resistor, capacitor or inductor is one choice of
 * package, value and rating out of the families in library/electrical — never a hand-written
 * part. Its id says the choice ("std.r.0603.10k.1pct"), and the module is made from the id, so
 * every lookup knows every standard part without a list of them.
 */

export interface StandardSpec {
  family: FamilyId;
  /** A package id of the family: "0603", "tant-b", "radial-d8" … */
  package: string;
  /** Ohm, farad or henry. */
  value: number;
  /** Per cent; the technology's usual one when absent. */
  tolerance?: number;
  /** Rated voltage: a capacitor needs one. */
  voltage?: number;
  /** A ceramic chip capacitor's dielectric: "x7r" when absent. */
  dielectric?: string;
}

export interface StandardPart {
  id: string;
  spec: Required<Pick<StandardSpec, 'family' | 'package' | 'value' | 'tolerance'>> & Pick<StandardSpec, 'voltage' | 'dielectric'>;
  family: StdFamily;
  technology: StdTechnology;
  pkg: StdPackage;
}

export const STANDARD_PREFIX = 'std.';
export const isStandardId = (id: string): boolean => id.startsWith(STANDARD_PREFIX);

const voltageCode = (volts: number) => String(volts).replace('.', 'v') + (Number.isInteger(volts) ? 'v' : '');
const voltageOf = (code: string) => (/^\d+v\d*$/.test(code) ? Number(code.replace(/v$/, '').replace('v', '.')) : NaN);
const list = (values: readonly (string | number)[]) => values.join(', ');

function seriesOf(technology: StdTechnology, tolerance: number, dielectric?: string): SeriesName[] {
  const fromDielectric = technology.dielectrics?.find((item) => item.id === dielectric)?.series;
  if (fromDielectric) return fromDielectric;
  const series = technology.values.series;
  return Array.isArray(series) ? series : series[String(tolerance)] ?? Object.values(series)[0];
}

/** Checks a choice against the library and fills in what was left out. Throws with what would be valid. */
export function standardPart(spec: StandardSpec): StandardPart {
  const family = familyOf(spec.family);
  if (!family) throw new Error(`There is no standard family "${spec.family}". Families: ${list(FAMILIES.map((item) => item.family))}.`);
  const found = packageOf(family, String(spec.package).toLowerCase());
  if (!found) throw new Error(`${family.name}s have no package "${spec.package}". Packages: ${list(family.technologies.flatMap((technology) => technology.packages.map((pkg) => pkg.id)))}.`);
  const { technology, pkg } = found;
  const unit = family.quantity.unit;

  let dielectric: string | undefined;
  if (technology.dielectrics) {
    dielectric = (spec.dielectric ?? technology.dielectrics[0].id).toLowerCase().replace(/^np0$/, 'c0g');
    if (!technology.dielectrics.some((item) => item.id === dielectric)) throw new Error(`A ${technology.name.toLowerCase()} has no dielectric "${spec.dielectric}". Dielectrics: ${list(technology.dielectrics.map((item) => item.id))}.`);
  } else if (spec.dielectric !== undefined) throw new Error(`Only a ceramic chip capacitor has a dielectric; ${pkg.id} is a ${technology.name.toLowerCase()}.`);

  const chosen = technology.dielectrics?.find((item) => item.id === dielectric);
  const what = chosen ? `${chosen.name} ceramic chip capacitor` : technology.name.toLowerCase();
  const tolerances = chosen?.tolerances ?? technology.tolerances, voltages = chosen?.voltages ?? technology.voltages;
  const usual = tolerances[0];
  const tolerance = spec.tolerance ?? usual;
  if (!tolerances.includes(tolerance)) throw new Error(`A ${what} comes in ±${list(tolerances)} %, not ±${tolerance} %.`);

  const value = tidy(Number(spec.value));
  const zero = value === 0 && technology.values.zero === true;
  if (!zero) {
    if (!(value > 0) || !Number.isFinite(value)) throw new Error(`A ${family.name.toLowerCase()} needs a value in ${unit}, such as ${formatValue(technology.values.min * 1000, unit)}.`);
    if (value < technology.values.min * (1 - 1e-9) || value > technology.values.max * (1 + 1e-9)) throw new Error(`${formatValue(value, unit)} is outside what a ${technology.name.toLowerCase()} comes in: ${formatValue(technology.values.min, unit)} to ${formatValue(technology.values.max, unit)}.`);
    const series = seriesOf(technology, tolerance, dielectric);
    if (!inSeries(value, series)) throw new Error(`${formatValue(value, unit)} is not a standard value (${series.join(' / ')}). The nearest are ${nearestStandard(value, series).map((near) => formatValue(near, unit)).join(' and ')}.`);
  }

  let voltage: number | undefined;
  if (voltages) {
    if (spec.voltage === undefined) throw new Error(`A capacitor needs its rated voltage. A ${what} comes in ${list(voltages)} V.`);
    voltage = Number(spec.voltage);
    if (!voltages.includes(voltage)) throw new Error(`A ${what} comes in ${list(voltages)} V, not ${spec.voltage} V.`);
  } else if (spec.voltage !== undefined) throw new Error(`A ${family.name.toLowerCase()} is not chosen by a rated voltage.`);

  const tokens = [valueCode(value, unit), ...(voltage !== undefined ? [voltageCode(voltage)] : []), ...(dielectric ? [dielectric] : []), ...(family.family === 'resistor' || tolerance !== usual ? [`${tolerance}pct`] : [])];
  const id = `${STANDARD_PREFIX}${family.code}.${pkg.id}.${tokens.join('.')}`;
  return { id, spec: { family: family.family, package: pkg.id, value, tolerance, ...(voltage !== undefined ? { voltage } : {}), ...(dielectric ? { dielectric } : {}) }, family, technology, pkg };
}

/** The choice a standard part's id says; null when it is not one (also when it names something the library does not hold). */
export function parseStandardId(id: string): StandardPart | null {
  if (!isStandardId(id)) return null;
  const [code, ...rest] = id.slice(STANDARD_PREFIX.length).split('.');
  const family = FAMILIES.find((item) => item.code === code), tail = rest.join('.');
  if (!family) return null;
  // A package id may carry a dot ("can-6.3x5.4"): the longest one the id starts with is the package.
  const pkg = family.technologies.flatMap((technology) => technology.packages).filter((item) => tail.startsWith(`${item.id}.`)).sort((a, b) => b.id.length - a.id.length)[0];
  if (!pkg) return null;
  const [valueToken, ...tokens] = tail.slice(pkg.id.length + 1).split('.');
  const value = parseValue(valueToken);
  if (value === null) return null;
  const spec: StandardSpec = { family: family.family, package: pkg.id, value };
  for (const token of tokens) {
    if (/^\d+pct$/.test(token)) spec.tolerance = Number(token.slice(0, -3));
    else if (Number.isFinite(voltageOf(token))) spec.voltage = voltageOf(token);
    else spec.dielectric = token;
  }
  try {
    const part = standardPart(spec);
    // One part, one id: an id written another way ("std.r.0603.10000r.1pct") is not a second part.
    return part.id === id ? part : null;
  } catch {
    return null;
  }
}

// ───────────────────────────── what a part looks like ─────────────────────────────

const DIGIT_COLORS = ['#1b1c20', '#7a4a21', '#c0392b', '#e67e22', '#e8c51c', '#2f9e44', '#2a63c9', '#7b3fb5', '#8c9097', '#f1f3f5'];
const GOLD = '#c9a24a', SILVER = '#c2c6cc';
const TOLERANCE_BAND: Record<number, string> = { 1: DIGIT_COLORS[1], 2: DIGIT_COLORS[2], 5: GOLD, 10: SILVER };

/** A value as digits and a power of ten: 4700 with two digits is 47 × 10². */
function digitsOf(value: number, count: number): { digits: string; exponent: number } {
  const exponent = Math.floor(Math.log10(value) + 1e-9) - (count - 1);
  return { digits: String(Math.round(value / 10 ** exponent)).padStart(count, '0'), exponent };
}

/** The colour bands of a leaded resistor (IEC 60062): three digits for 1 %, two for 5 %, the multiplier, the tolerance. */
export function resistorBands(ohms: number, tolerance: number): string[] {
  if (!(ohms > 0)) return [DIGIT_COLORS[0]];
  const { digits, exponent } = digitsOf(ohms, tolerance <= 2 ? 3 : 2);
  const multiplier = exponent === -1 ? GOLD : exponent === -2 ? SILVER : DIGIT_COLORS[exponent] ?? DIGIT_COLORS[0];
  return [...[...digits].map((digit) => DIGIT_COLORS[Number(digit)]), multiplier, TOLERANCE_BAND[tolerance] ?? GOLD];
}

/** What is printed on the part, where the real one carries a marking. */
function markingOf(part: StandardPart): string | undefined {
  const { family, technology, pkg, spec } = part;
  if (family.family === 'resistor') {
    if (technology.mount !== 'smd' || pkg.id === '0402') return undefined;
    if (spec.value === 0) return '0';
    // Three digits for 5 %, four for 1 % (EIA): two or three digits and the number of zeros; R is the decimal point below 10 Ω or 100 Ω.
    const count = spec.tolerance <= 1 ? 3 : 2, { digits, exponent } = digitsOf(spec.value, count);
    return exponent >= 0 ? `${digits}${exponent}` : `${digits.slice(0, count + exponent)}R${digits.slice(count + exponent)}`;
  }
  if (family.family === 'capacitor') {
    if (technology.id === 'mlcc') return undefined;
    const farads = formatValue(spec.value, 'F').replace(' ', '').replace('F', '');
    return technology.id === 'disc' ? farads : `${farads} ${spec.voltage}V`;
  }
  return technology.mount === 'smd' && technology.id === 'power' ? formatValue(spec.value, 'H').replace(' ', '').replace('H', '') : undefined;
}

const lookOf = (part: StandardPart) => ({
  body: part.pkg.body,
  color: part.technology.color,
  polarized: part.technology.polarized,
  ...(part.family.family === 'resistor' && part.technology.mount === 'tht' && part.spec.value > 0 ? { bands: resistorBands(part.spec.value, part.spec.tolerance) } : {}),
});

const pictures = new Map<string, { svg: string; url: string } | null>();

function pictured(id: string): { svg: string; url: string } | undefined {
  let picture = pictures.get(id);
  if (picture === undefined) {
    const part = parseStandardId(id), marking = part && markingOf(part);
    const svg = part ? componentPicture({ ...lookOf(part), ...(marking ? { marking } : {}) }) : undefined;
    picture = svg ? { svg, url: pictureUrl(svg) } : null;
    // Ids are free text from outside: what is kept is bounded.
    if (pictures.size > 4000) pictures.clear();
    pictures.set(id, picture);
  }
  return picture ?? undefined;
}

/** The picture of a standard part: an SVG as text (core/library/picture.ts). Undefined for any other module. */
export const standardPicture = (id: string): string | undefined => pictured(id)?.svg;
/** The same picture as an address an image can show. */
export const standardPictureUrl = (id: string): string | undefined => pictured(id)?.url;

// ───────────────────────────── the module ─────────────────────────────

/** "10 kΩ", "100 nF · 50 V · X7R": the value as the sheet writes it beside the symbol, then what else tells parts apart. */
function symbolValue(part: StandardPart): string {
  const { family, technology, pkg, spec } = part;
  const dielectric = technology.dielectrics?.find((item) => item.id === spec.dielectric)?.name.split(' ')[0];
  return [
    formatValue(spec.value, family.quantity.unit),
    ...(spec.voltage !== undefined ? [`${spec.voltage} V`] : []),
    ...(dielectric ? [dielectric] : []),
    ...(family.family === 'resistor' ? [`${spec.tolerance}%`] : []),
    pkg.label,
  ].join(' · ');
}

function build(part: StandardPart): ModuleDef {
  const { id, family, technology, pkg, spec } = part;
  const { name: footprintName, footprint, source } = libraryFootprint(pkg.footprint);
  const unit = family.quantity.unit, value = formatValue(spec.value, unit);
  const dielectric = technology.dielectrics?.find((item) => item.id === spec.dielectric);
  const kind = dielectric ? `${dielectric.name.split(' ')[0]} ceramic capacitor` : technology.subcategory.toLowerCase();
  const rated = spec.voltage !== undefined ? ` ${spec.voltage} V` : '';
  const jumper = spec.value === 0;
  const name = jumper ? `0 Ω jumper · ${pkg.id}` : `${value}${rated} ${family.family === 'resistor' ? `±${spec.tolerance} % ` : ''}${kind} · ${pkg.name.split(' · ')[0]}`;

  const pins: PinDef[] = footprint.pads.map((pad, i): PinDef => ({
    id: pad.number,
    name: technology.polarized ? (i === 0 ? '+' : '−') : pad.number,
    kind: 'passive',
    side: i === 0 ? 'left' : 'right',
    pos: [pad.at[0], pad.at[1]],
    ...(technology.polarized ? { functions: [i === 0 ? 'POSITIVE_TERMINAL' : 'NEGATIVE_TERMINAL'] } : {}),
  }));
  const pcb: PcbFootprint = {
    width: footprint.body[2] - footprint.body[0],
    height: footprint.body[3] - footprint.body[1],
    // A footprint's name is a file name downstream, where a dot is not allowed: KiCad's "CP_Elec_6.3x5.4" is kept in the provenance.
    name: footprintName.replace(/\./g, '_'),
    pads: footprint.pads.map((pad) => ({ number: pad.number, pinId: pad.number, at: [pad.at[0], pad.at[1]], size: [pad.size[0], pad.size[1]], drill: pad.drill, shape: pad.shape, ...(pad.corner !== undefined ? { corner: pad.corner } : {}) })),
    courtyard: footprint.courtyard.map(([x, y]) => [x, y]),
    silk: footprint.silk.map((line) => line.map(([x, y]) => [x, y])),
    provenance: { manufacturer: source.author, mpn: pkg.footprint, revision: `KiCad footprint library, format ${source.formatVersion}; ${source.license}`, url: source.url },
    ...(technology.polarity ? { assembly: [`Polarised: pad 1 is the positive terminal. ${technology.polarity}`] } : {}),
  };
  const ratings = pkg.ratings ?? {};
  const mounting = technology.mount === 'smd' ? 'surface-mount' : 'through-hole';
  return {
    id,
    name,
    domain: 'electronic',
    category: 'passive',
    subcategory: technology.subcategory,
    refPrefix: family.refPrefix,
    manufacturer: 'Generic',
    standard: 'IEC 60063 value · KiCad / IPC-7351 land pattern',
    description: `${technology.summary}${technology.polarity ? ` Polarised. ${technology.polarity}` : ''} A standard part of the library: any maker's ${kind} of this size, value and rating fits${Object.keys(ratings).length ? '' : '; what is not listed here — current, ripple, ESR, temperature range — depends on the part bought'}. Its land pattern is ${pkg.footprint} of KiCad's footprint library; its 3D body is drawn from the package's dimensions, not a maker's model.${technology.bodyNote ? ` ${technology.bodyNote}` : ''}${pkg.note ? ` ${pkg.note}` : ''}`,
    tags: ['standard', family.family, technology.id, mounting, technology.mount === 'smd' ? 'smd' : 'tht', pkg.id, valueCode(spec.value, unit), value.replace(' ', ''), ...(technology.polarized ? ['polarized'] : ['non-polarized']), ...(dielectric ? [dielectric.id] : [])],
    specs: {
      [family.quantity.key]: tidy(spec.value * family.quantity.scale),
      ...(jumper ? {} : { tolerance_pct: spec.tolerance }),
      ...(spec.voltage !== undefined ? { rated_voltage_V: spec.voltage } : {}),
      ...(dielectric ? { dielectric: dielectric.name } : {}),
      ...(family.family === 'capacitor' ? { capacitor_type: technology.id, polarity: technology.polarized ? 'polarized' : 'non-polarized', ...(technology.polarized ? { positive_pin: '1', negative_pin: '2' } : {}) } : {}),
      ...ratings,
      package: pkg.id,
      mounting,
      footprint: pkg.footprint,
      ...(technology.ratings ? { ratings_source_url: technology.ratings.url } : {}),
    },
    geometry: { primitives: bodyGeometry(pkg.body, lookOf(part)) },
    pins,
    ports: [SEAT_PORT],
    schematicSymbol: { kind: technology.symbol, value: jumper ? `0 Ω · ${pkg.id}` : symbolValue(part) },
    footprint: pcb,
    source: 'builtin',
  };
}

const made = new Map<string, ModuleDef | null>();

// A part is made from the families in effect: when the libraries change, what was made is made again.
onLibraries(() => {
  made.clear();
  pictures.clear();
});

/** The module of a standard part, from its id alone; the same object every time. Undefined for any other id. */
export function standardModule(id: string): ModuleDef | undefined {
  if (!isStandardId(id)) return undefined;
  let def = made.get(id);
  if (def === undefined) {
    const part = parseStandardId(id);
    def = part ? build(part) : null;
    // Ids are free text from outside: what is kept is bounded.
    if (made.size > 4000) made.clear();
    made.set(id, def);
  }
  return def ?? undefined;
}
