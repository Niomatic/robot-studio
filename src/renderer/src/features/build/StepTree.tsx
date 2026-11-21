import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { TreeNode } from './stepTreeModel';

/** A node of the tree opens by itself when it holds a few places; a long list waits for its chevron. */
const OPEN_UP_TO = 6;

/** The open step's sections as a tree under it: a click goes there in the sheet, the chevron folds a section. */
export function StepTree({ nodes, currentAssemblyStep, onPick }: { nodes: TreeNode[]; currentAssemblyStep?: number; onPick(node: TreeNode): void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!nodes.length) return null;
  const list = (items: TreeNode[], depth: number) => {
    // A row without a chevron keeps its room only where a row beside it has one, so the labels of a level line up.
    const folds = items.some((n) => n.children?.length);
    return (
      <ul className="bd-subtree-list">
        {items.map((node, i) => {
          const key = `${node.block}#${i}`;
          const kids = node.children?.length ? node.children : null;
          const isOpen = kids ? (open[key] ?? (kids.length <= OPEN_UP_TO || kids.some((child) => child.assemblyStep !== undefined))) : false;
          const current = node.assemblyStep !== undefined && node.assemblyStep === currentAssemblyStep;
          return (
            <li key={key} className={`bd-node ${depth ? 'child' : ''}`}>
              <div className="bd-node-row">
                {kids ? (
                  <button className={`bd-node-fold ${isOpen ? 'open' : ''}`} aria-expanded={isOpen} aria-label={isOpen ? `Fold ${node.label}` : `Unfold ${node.label}`} onClick={() => setOpen({ ...open, [key]: !isOpen })}>
                    <ChevronRight size={12} />
                  </button>
                ) : (
                  folds && <span className="bd-node-fold none" />
                )}
                <button className="bd-node-label" title={node.label} aria-current={current ? 'step' : undefined} onClick={() => onPick(node)}>
                  <span>{node.label}</span>
                  {node.count !== undefined && <span className="bd-count">{node.count}</span>}
                </button>
              </div>
              {kids && isOpen && list(kids, depth + 1)}
            </li>
          );
        })}
      </ul>
    );
  };
  return <nav className="bd-subtree">{list(nodes, 0)}</nav>;
}
