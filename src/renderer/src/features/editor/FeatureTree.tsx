import { ArrowDown, ArrowUp, Boxes, ChevronLeft, ChevronRight, Folder, GitCommitHorizontal, Layers3, Search, SquareStack, Trash2, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Feature, PlaneName } from '@core/solid';
import { CadToolIcon, type CadIconName } from './CadToolIcon';
import { findFeatures, operationFamily, OPERATION_FAMILIES } from './featureCatalog';
import './featureTools.css';

const PLANES: { name: string; plane: PlaneName }[] = [{ name: 'Top', plane: 'XY' }, { name: 'Front', plane: 'XZ' }, { name: 'Right', plane: 'YZ' }];

function featureIcon(feature: Feature): CadIconName {
  if (feature.op === 'hole') return feature.profile?.type ?? 'hole';
  if (feature.op === 'extrude' && feature.mode === 'cut') return 'cut';
  return feature.op;
}

export function FeatureTree({ name, features, selected, reveal, partSelected, nested, locked, navigationLocked = false, machining, sketchIndex, laser, onSelectPart, onPlaneSketch, onEditSketch, onSelect, onEnter, onBack, onMove, onRemove }: {
  name?: string;
  features: Feature[];
  selected: number | null;
  reveal?: { index: number } | null;
  partSelected?: boolean;
  nested: boolean;
  locked: boolean;
  navigationLocked?: boolean;
  machining?: boolean;
  sketchIndex?: number | null;
  laser?: boolean;
  onSelectPart?: () => void;
  onPlaneSketch?: (plane: PlaneName) => void;
  onEditSketch?: (index: number) => void;
  onSelect(index: number): void;
  onEnter(index: number): void;
  onBack(): void;
  onMove(index: number, direction: -1 | 1): void;
  onRemove(index: number): void;
}) {
  const [grouped, setGrouped] = useState(true);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const tree = useRef<HTMLDivElement>(null);
  const revealed = useRef<typeof reveal>(null);
  useLayoutEffect(() => {
    if (!reveal || reveal === revealed.current) return;
    const row = tree.current?.querySelector<HTMLButtonElement>(`[data-feature-index="${reveal.index}"]`);
    if (!row && query) { setQuery(''); return; }
    if (row) {
      const group = row.closest('details');
      if (group) group.open = true;
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    revealed.current = reveal;
  }, [reveal, query]);
  const indexed = findFeatures(features, query);
  const readOnly = locked || navigationLocked;
  const editingLocked = readOnly || !indexed.some((item) => item.i === selected);
  const rows = (items: typeof indexed) => items.map(({ feature, i, label }) => {
    const sketchPlane = feature.op === 'extrude' ? feature.plane ?? 'XY' : feature.op === 'revolve' ? 'XZ' : null;
    return <li key={i}>
      <div className="cad-operation-row">
        <button type="button" className="cad-model-node" data-feature-index={i} aria-pressed={selected === i && !navigationLocked} title={`${label} · rebuild step ${i + 1}`} disabled={navigationLocked} onClick={() => onSelect(i)} onDoubleClick={feature.op === 'body' ? () => onEnter(i) : undefined}>
          <CadToolIcon name={featureIcon(feature)} size={22} /><span>{label}</span><small>{i + 1}</small>
        </button>
        {feature.op === 'body' && <button type="button" className="icon-btn" title="Open sub-body features" aria-label={`Open sub-body ${i + 1}`} disabled={navigationLocked} onClick={() => onEnter(i)}><ChevronRight size={15} /></button>}
      </div>
      {sketchPlane && onEditSketch && <button type="button" className="cad-sketch-node" aria-pressed={navigationLocked && sketchIndex === i} aria-label={`Edit sketch for ${label}, step ${i + 1}`} title={`Edit sketch on ${sketchPlane}`} disabled={readOnly} onClick={() => onEditSketch(i)}>
        <CadToolIcon name="sketch" size={17} /><span>Sketch</span><small>{sketchPlane}</small>
      </button>}
    </li>;
  });
  return <aside className="cad-tree" aria-label="Feature history">
    <header>
      {nested && <button type="button" className="icon-btn" title="Parent feature list" aria-label="Parent feature list" disabled={navigationLocked} onClick={onBack}><ChevronLeft size={16} /></button>}
      <Boxes size={16} /><h2>{nested ? 'Sub-body features' : 'Model tree'}</h2>
      {(features.length > 1 || searching) && <button type="button" className="icon-btn cad-tree-find" aria-label="Find a feature" title="Find a feature" aria-expanded={searching} onClick={() => { setSearching(!searching); setQuery(''); }}><Search size={15} /></button>}
    </header>
    {searching && <div role="search" className="cad-tree-query"><Search size={13} /><input autoFocus type="search" aria-label="Filter features" placeholder="Find a feature…" value={query}
      onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setSearching(false); setQuery(''); } }} />
      <button type="button" className="icon-btn" aria-label="Close feature search" onClick={() => { setSearching(false); setQuery(''); }}><X size={13}/></button></div>}
    <div className="cad-feature-views" role="group" aria-label="Feature list view">
      <button type="button" aria-pressed={grouped} onClick={() => setGrouped(true)}><Layers3 size={13} />Operations</button>
      <button type="button" aria-pressed={!grouped} onClick={() => setGrouped(false)}><GitCommitHorizontal size={13} />History</button>
    </div>
    <div className="cad-feature-list" ref={tree}>
      <button type="button" className="cad-model-root" aria-pressed={!!partSelected && !navigationLocked} disabled={!onSelectPart || navigationLocked} title="Part properties" onClick={onSelectPart}><CadToolIcon name="body" size={23} /><strong>{name || 'Part'}</strong></button>
      {!query && <details className="cad-tree-group cad-reference-planes" open={!features.length}>
        <summary><ChevronRight size={12} /><SquareStack size={14} /><span>Reference planes</span></summary>
        {PLANES.filter(({ plane }) => !laser || plane === 'XY').map(({ name, plane }) => <button type="button" key={plane} className="cad-plane-node" title={`Start a sketch on ${plane}`} disabled={readOnly || !onPlaneSketch} onClick={() => onPlaneSketch?.(plane)}><i data-plane={plane} aria-hidden="true" /><span>{name} plane</span><small>{plane}</small></button>)}
      </details>}
      {query && !indexed.length && <p className="cad-tree-no-match" role="status">No matching features</p>}
      {navigationLocked && !machining && sketchIndex == null && <div className="cad-active-sketch"><CadToolIcon name="sketch" size={19} />New sketch</div>}
      {grouped ? Object.entries(OPERATION_FAMILIES).map(([family, label]) => {
          const items = indexed.filter(({ feature }) => operationFamily(feature) === family);
          return items.length > 0 && <details className="cad-tree-group" key={family} open><summary><ChevronRight size={12} /><Folder size={14} /><span>{label}</span><small>{items.length}</small></summary><ol>{rows(items)}</ol></details>;
        }) : <ol>{rows(indexed)}</ol>}
    </div>
    <footer>
      <button type="button" className="icon-btn" title="Move feature up" aria-label="Move feature up" disabled={editingLocked || !!query || selected === null || selected <= 0} onClick={() => onMove(selected!, -1)}><ArrowUp size={16} /></button>
      <button type="button" className="icon-btn" title="Move feature down" aria-label="Move feature down" disabled={editingLocked || !!query || selected === null || selected >= features.length - 1} onClick={() => onMove(selected!, 1)}><ArrowDown size={16} /></button>
      <button type="button" className="icon-btn" title="Remove feature" aria-label="Remove feature" disabled={editingLocked || features.length <= 1} onClick={() => onRemove(selected!)}><Trash2 size={16} /></button>
    </footer>
  </aside>;
}
