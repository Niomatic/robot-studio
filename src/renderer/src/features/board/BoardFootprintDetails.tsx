import { ArrowUpRight } from 'lucide-react';
import { resolvedFootprint, type PcbFootprintModel } from '@core/pcbFootprint';
import { PCB_MODEL_ASSETS, pcbModelAsset } from '@core/pcbModelAssets';
import type { ModuleDef } from '@core/types';
import { formatPcbLength, formatPcbValue, type PcbUnits } from '@core/pcbUnits';
import './pcbProperties.css';

/** Fabrication identity belongs to the module; a display model is never proof of its ratings. */
export function BoardFootprintDetails({ def, units = 'mm' }: { def: ModuleDef; units?: PcbUnits }) {
  const footprint = resolvedFootprint(def), source = footprint.provenance;
  const vector = (values: number[], separator = ', ') => values.map((value) => formatPcbValue(value, units)).join(separator);
  return <section className="pcb-footprint-details">
    <div className={'pcb-footprint-status ' + (footprint.verified ? 'sourced' : 'unverified')}>{footprint.verified ? 'Sourced footprint' : footprint.pads.length ? 'Unverified footprint' : 'No carrier pads'}<span>{footprint.pads.length} pads · {footprint.holes.length} mounting holes</span></div>
    <details className="pcb-property-fold"><summary>Physical footprint</summary><dl><dt>Library name</dt><dd>{footprint.name ?? 'Generic carrier interface'}</dd><dt>Envelope</dt><dd>{formatPcbValue(footprint.width, units)} × {formatPcbLength(footprint.height, units)}</dd><dt>Pad technology</dt><dd>{footprint.pads.length ? 'Plated through-hole' : 'No solder pads'}</dd><dt>Courtyard</dt><dd>{footprint.courtyard.length} vertices</dd>{source && <><dt>Manufacturer</dt><dd>{source.manufacturer}</dd><dt>Part number</dt><dd>{source.mpn}</dd><dt>Revision</dt><dd>{source.revision}</dd><dt>Geometry source</dt><dd><SourceLink url={source.url} /></dd></>}</dl>
      {footprint.warnings.map((warning) => <p className="pcb-property-warning" key={warning}>{warning}</p>)}
      {footprint.offboardPins.length > 0 && <p className="pcb-note">External terminals without a carrier solder pad: <code>{footprint.offboardPins.join(', ')}</code>.</p>}
    </details>
    {footprint.pads.length > 0 && <details className="pcb-property-fold"><summary>Physical pads <span>{footprint.pads.length}</span></summary><table className="pcb-property-pads"><caption>Module-local dimensions · {units}</caption><thead><tr><th>Pad / pin</th><th>Position</th><th>Copper / drill</th></tr></thead><tbody>{footprint.pads.map((pad) => <tr key={pad.number}><th>{pad.number}<small>{pad.pinId}</small></th><td>{vector(pad.at)}<small>{pad.shape}</small></td><td>{vector(pad.size, ' × ')}<small>Ø{formatPcbValue(pad.drill, units)} drill</small></td></tr>)}</tbody></table></details>}
    {footprint.holes.length > 0 && <details className="pcb-property-fold"><summary>Module mounting holes <span>{footprint.holes.length}</span></summary><dl>{footprint.holes.map((hole) => <div className="pcb-property-row" key={hole.id}><dt>{hole.id}</dt><dd>Ø{formatPcbLength(hole.diameter, units)}<small>{vector(hole.at)} {units} · unplated</small></dd></div>)}</dl></details>}
    <details className="pcb-property-fold"><summary>3D models <span>{footprint.models.length}</span></summary>{footprint.models.length ? footprint.models.map((model, i) => <ModelDetails key={model.assetId + ':' + i} model={model} units={units} />) : <p className="pcb-note">No attached model asset. 3D review uses the module’s illustrative geometry.</p>}</details>
    {footprint.assembly.length > 0 && <details className="pcb-property-fold"><summary>Assembly notes</summary><ul className="pcb-property-notes">{footprint.assembly.map((note, i) => <li key={i}>{note}</li>)}</ul></details>}
  </section>;
}

function ModelDetails({ model, units }: { model: PcbFootprintModel; units: PcbUnits }) {
  const asset = Object.hasOwn(PCB_MODEL_ASSETS, model.assetId) ? pcbModelAsset(model.assetId) : undefined;
  if (!asset) return <p className="pcb-property-warning">Model asset {model.assetId} is unavailable in the bundled library.</p>;
  const accuracy = { vendor: 'Source / vendor geometry', library: 'Nominal library model', 'dimensioned-envelope': 'Dimensioned envelope' }[asset.accuracy];
  return <article className="pcb-property-model"><strong>{asset.name}</strong><span>{accuracy}</span><dl><dt>Offset · {units}</dt><dd>{model.offset.map((value) => formatPcbValue(value, units)).join(', ')}</dd><dt>Rotation · °</dt><dd>{model.rotation.join(', ')}</dd><dt>License</dt><dd>{asset.license}</dd><dt>Source</dt><dd><SourceLink url={asset.source.url} /></dd></dl>{asset.notes?.map((note, i) => <p className="pcb-note" key={i}>{note}</p>)}</article>;
}

function SourceLink({ url }: { url: string }) {
  try { const parsed = new URL(url); if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) return <a href={parsed.href} target="_blank" rel="noreferrer">Source <ArrowUpRight size={11} /></a>; } catch { /* Invalid source metadata stays inert. */ }
  return <span>Source unavailable</span>;
}
