import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import './navTree.css';

/**
 * A group of the PCB navigator drawn as a tree (brief 156): a head with its node, its name, its count and what else it
 * says, folding open onto its rows, which hang from one line like a timeline, each on its own branch.
 */
export function NavTreeGroup({ label, detail, tone, count, extra, open, toggle, children }: { label: string; detail?: string; tone: string; count: number; extra?: ReactNode; open: boolean; toggle(): void; children: ReactNode }) {
  return <section className={'nav-tree-group' + (open ? ' open' : '')} style={{ ['--nav-tone' as string]: tone }}>
    <button type="button" className="nav-tree-head" aria-expanded={open} onClick={toggle}>
      <ChevronRight size={12} className="nav-tree-chevron" /><i className="nav-tree-node" /><span><b>{label}</b>{detail && <small>{detail}</small>}</span>{extra}<em>{count}</em>
    </button>
    {open && <ul className="nav-tree-children">{children}</ul>}
  </section>;
}

/** One row on the line. */
export const NavTreeItem = ({ children }: { children: ReactNode }) => <li className="nav-tree-item">{children}</li>;
