import { Fragment, type CSSProperties, type ReactNode } from 'react';
import './flowchart.css';

export type FlowTone = 'blue' | 'cyan' | 'violet' | 'green' | 'amber';

export interface FlowNode {
  id: string;
  title: string;
  subtitle?: string;
  tag?: string;
  link?: string;
  art?: ReactNode;
  tone: FlowTone;
}

const AXES = [
  { name: 'across', box: '0 0 100 64', path: 'M0 18 C41 18 59 46 100 46', arrow: 'M82 37 L94 46 L82 54' },
  { name: 'down', box: '0 0 80 48', path: 'M26 0 C26 22 54 26 54 48', arrow: 'M45 35 L54 44 L61 35' },
] as const;

function FlowEdge({ tone, label, reached, moving }: { tone: FlowTone; label?: string; reached: boolean; moving: boolean }) {
  return (
    <span className={`lc-edge lc-tone-${tone}${reached ? ' reached' : ''}`} aria-hidden="true">
      {label && <small>{label}</small>}
      {AXES.map(({ name, box, path, arrow }) => (
        <svg key={name} className={`lc-curve lc-curve-${name}`} viewBox={box} preserveAspectRatio="none">
          <path className="lc-edge-halo" d={path} />
          <path d={path} />
          <path d={arrow} />
          {moving && <circle className="lc-flow-packet" r="3.2"><animateMotion path={path} dur="1.15s" repeatCount="indefinite" /></circle>}
        </svg>
      ))}
    </span>
  );
}

export function Flowchart({ label, mode, nodes, active, playing, onSelect }: {
  label: string;
  mode: 'story' | 'lifecycle' | 'route';
  nodes: readonly FlowNode[];
  active?: string;
  playing?: boolean;
  onSelect?(id: string): void;
}) {
  const activeIndex = nodes.findIndex((node) => node.id === active);
  return (
    <div className="lc-flow-shell">
      <div className={`lc-flow lc-flow-${mode}`} role="group" aria-label={label} style={{ '--lc-links': nodes.length - 1 } as CSSProperties}>
        {nodes.map((node, index) => {
          const selected = index === activeIndex;
          const attributes = {
            className: `lc-flow-node lc-tone-${node.tone}${selected ? ' active' : ''}`,
            'data-inlet': index > 0 ? '' : undefined,
            'data-outlet': index < nodes.length - 1 ? '' : undefined,
          };
          const content = <>
            {node.art && <span className="lc-flow-art" aria-hidden="true">{node.art}</span>}
            <span className="lc-flow-copy">
              {node.tag && <small className="lc-flow-tag">{node.tag}</small>}
              <strong>{node.title}</strong>
              {node.subtitle && <small className="lc-flow-subtitle">{node.subtitle}</small>}
            </span>
          </>;
          return (
            <Fragment key={node.id}>
              {onSelect
                ? <button {...attributes} type="button" aria-pressed={selected} onClick={() => onSelect(node.id)}>{content}</button>
                : <div {...attributes}>{content}</div>}
              {index < nodes.length - 1 && <FlowEdge tone={node.tone} label={node.link} reached={index <= activeIndex}
                moving={!!playing && (mode !== 'story' || selected)} />}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
