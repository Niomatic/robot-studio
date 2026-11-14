import { ChevronRight, Folder } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { buildFolderName, plannedFiles, type BuildPlan, type BuildStepId, type WrittenFile } from '@core/build';

interface Node {
  name: string;
  path: string;
  dir: boolean;
  step: BuildStepId | null;
  what?: string;
  bytes?: number;
  children: Node[];
}

/**
 * The files the build is made of: what an export writes, as it planned them — and, once it
 * has been written, as they are, with their sizes (the Gerber layers and compiled programs
 * are known only then).
 */
function tree(plan: BuildPlan, written: WrittenFile[] | null): Node {
  const root: Node = { name: buildFolderName(plan.robot), path: '', dir: true, step: null, children: [] };
  const sizes = new Map(written?.map((f) => [f.path, f]) ?? []);
  const planned = plannedFiles(plan).filter((f) => !(f.path.endsWith('/') && written?.some((w) => w.path.startsWith(f.path))));
  const extra = (written ?? []).filter((w) => !planned.some((p) => p.path === w.path));
  for (const file of [...planned.map((p) => ({ ...p, bytes: sizes.get(p.path)?.bytes })), ...extra.map((w) => ({ path: w.path, step: w.step, what: undefined, bytes: w.bytes }))]) {
    const parts = file.path.replace(/\/$/, '').split('/');
    let node = root;
    parts.forEach((name, i) => {
      const last = i === parts.length - 1;
      const path = parts.slice(0, i + 1).join('/');
      let child = node.children.find((c) => c.name === name);
      if (!child) node.children.push((child = { name, path, dir: !last || file.path.endsWith('/'), step: file.step, children: [] }));
      if (last) Object.assign(child, { what: file.what, bytes: file.bytes });
      node = child;
    });
  }
  return root;
}

const size = (bytes?: number) => (bytes === undefined ? '' : bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const ext = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).slice(0, 5) : '');

export function FileTree({ plan, written, onStep }: { plan: BuildPlan; written: WrittenFile[] | null; onStep(step: BuildStepId): void }) {
  const root = useMemo(() => tree(plan, written), [plan, written]);
  // The steps and what they are made of start open; the folders of many like files (Gerber layers, a sketch, the compiled program) closed.
  const [toggled, setToggled] = useState<Set<string>>(new Set());
  const open = (n: Node, depth: number) => (depth < 3 && n.name !== 'gerbers' && n.name !== 'compiled') !== toggled.has(n.path);
  const flip = (path: string) => setToggled((t) => new Set(t.has(path) ? [...t].filter((p) => p !== path) : [...t, path]));

  const rows: ReactElement[] = [];
  const walk = (n: Node, depth: number) => {
    const pad = { paddingLeft: 6 + depth * 14 };
    if (n.dir) {
      const isOpen = open(n, depth);
      rows.push(
        <button key={n.path || '/'} className="bd-row dir" style={pad} title={n.what} onClick={() => flip(n.path)}>
          <ChevronRight size={12} className={`bd-chev ${isOpen ? 'open' : ''}`} />
          <Folder size={13} />
          <span className="bd-name">{n.name}</span>
          <span className="bd-size">{n.children.length ? `${n.children.length}` : 'after export'}</span>
        </button>,
      );
      if (isOpen) for (const c of n.children) walk(c, depth + 1);
    } else {
      rows.push(
        <button key={n.path} className="bd-row" style={pad} title={n.what ? `${n.name} — ${n.what}` : n.name} onClick={() => n.step && onStep(n.step)}>
          <span className="bd-ext">{ext(n.name).toUpperCase()}</span>
          <span className="bd-name">{n.name}</span>
          <span className="bd-size">{size(n.bytes)}</span>
        </button>,
      );
    }
  };
  walk(root, 0);
  return <div className="bd-tree">{rows}</div>;
}
