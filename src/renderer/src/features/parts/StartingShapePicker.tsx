import { Search, SquareDashed, X } from 'lucide-react';
import { useState } from 'react';
import { TEMPLATE_FAMILY_LABEL, type TemplateFamily } from '@core/templates';
import { TemplateIcon } from './TemplateIcon';
import { findStartingShapes, type ShapeFilter } from './startingShapeModel';
import './startingShape.css';

const families = Object.keys(TEMPLATE_FAMILY_LABEL) as TemplateFamily[];

export function StartingShapePicker({ selectedId, onSelect, onBlank }: {
  selectedId?: string;
  onSelect(id: string): void;
  onBlank?(): void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ShapeFilter>('all');
  const matches = findStartingShapes(query, filter);
  return (
    <div className="starting-shapes">
      <div className="starting-shape-search">
        <Search size={14} aria-hidden="true" />
        <input type="search" aria-label="Search starting shapes" placeholder="Find a starting shape…" value={query} onChange={(event) => setQuery(event.target.value)} />
        {query && <button className="icon-btn" type="button" aria-label="Clear search" onClick={() => setQuery('')}><X size={13} /></button>}
      </div>
      <div className="starting-shape-filters" role="group" aria-label="Starting shape categories">
        <button className="btn sm" type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
        {families.map((id) => (
          <button key={id} className="btn sm" type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{TEMPLATE_FAMILY_LABEL[id]}</button>
        ))}
      </div>
      {onBlank && <button className="parts-template starting-shape-blank" type="button" onClick={onBlank}><SquareDashed size={21} /> Start blank</button>}
      {!matches.length && <p className="parts-form-description" role="status">No starting shapes match this search.</p>}
      {families.map((id) => {
        const shapes = matches.filter((template) => template.family === id);
        if (!shapes.length) return null;
        return (
          <div className="starting-shape-category" role="group" aria-label={TEMPLATE_FAMILY_LABEL[id]} key={id}>
            {filter === 'all' && <p>{TEMPLATE_FAMILY_LABEL[id]}</p>}
            <div className="parts-template-grid">
              {shapes.map((shape) => (
                <button key={shape.id} className="parts-template" type="button" aria-pressed={shape.id === selectedId} title={shape.description} onClick={() => onSelect(shape.id)}>
                  <TemplateIcon templateId={shape.id} /> <span>{shape.name}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
