import { Cable, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { boardById } from '@core/boards';
import { electricalRole } from '@core/electricalRole';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import type { ModuleLookup, Project } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { SchematicIcon } from '@/features/wiring/SchematicIcons';

/** Where a found thing is drawn, and how to go there. */
export interface Found {
  key: string;
  kind: 'part' | 'net';
  id: string;
  title: string;
  detail: string;
  where: string;
  section: 'boards' | 'actuators' | 'batteries' | 'modules';
  boardId?: string;
  sheetId?: string;
}

const SECTION = { actuator: 'actuators', battery: 'batteries', module: 'modules' } as const;

/** Every electrical part and every net of the project as something to find (brief 166): designators, names, values, net names. */
export function findables(project: Project, lookup: ModuleLookup): Found[] {
  const page = (boardId: string, sheetId: string) => `${boardById(project, boardId).name} / ${boardSheets(project, boardId).find((sheet) => sheet.id === sheetId)?.name ?? sheetId}`;
  const parts = project.parts.flatMap((part): Found[] => {
    const def = lookup(part.moduleId), role = electricalRole(def);
    if (!def?.pins?.length || !role) return [];
    const at = schematicSheetOfPart(project, part.id);
    const value = def.schematicSymbol?.value;
    const detail = [part.schematicAppearance?.title ?? part.name, value && value !== part.name ? value : ''].filter(Boolean).join(' · ');
    if (at && (role === 'component' || role === 'module')) return [{ key: `part:${part.id}`, kind: 'part', id: part.id, title: part.id, detail, where: page(at.boardId, at.sheetId), section: 'boards', boardId: at.boardId, sheetId: at.sheetId }];
    const section = role === 'component' ? null : SECTION[role as keyof typeof SECTION];
    return section ? [{ key: `part:${part.id}`, kind: 'part', id: part.id, title: part.id, detail, where: { actuators: 'Actuators', batteries: 'Batteries', modules: 'Modules' }[section], section }] : [];
  });
  const byPart = new Map(parts.map((item) => [item.id, item]));
  const nets = project.nets.flatMap((net): Found[] => {
    const first = net.nodes.map((node) => byPart.get(node.partId)).find((item) => item?.section === 'boards') ?? net.nodes.map((node) => byPart.get(node.partId)).find(Boolean);
    if (!first) return [];
    const pages = new Set(net.nodes.map((node) => byPart.get(node.partId)?.where).filter(Boolean));
    return [{ key: `net:${net.id}`, kind: 'net', id: net.id, title: net.name, detail: `${net.nodes.length} pins`, where: pages.size > 1 ? `${first.where} and ${pages.size - 1} more` : first.where, section: first.section, ...(first.boardId ? { boardId: first.boardId, sheetId: first.sheetId } : {}) }];
  });
  return [...parts, ...nets];
}

/** How well a thing matches what was typed: 0 is none; a designator or a net named exactly comes first. */
export function findScore(item: Found, query: string): number {
  const words = query.trim().toLowerCase();
  if (!words) return 1;
  const title = item.title.toLowerCase(), detail = item.detail.toLowerCase();
  return title === words ? 4 : title.startsWith(words) ? 3 : title.includes(words) ? 2 : detail.includes(words) ? 1 : 0;
}

/**
 * Find (Ctrl+F) in the Schematic place (brief 166): a part or a net anywhere — any board, page or device group — by its
 * designator, name, value or net name. Enter opens its page, selects it and brings it into view.
 */
export function SchematicFind({ close }: { close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const navigate = useApp((s) => s.setSchematicView);
  const select = useApp((s) => s.select);
  const selectNet = useApp((s) => s.selectNet);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const all = useMemo(() => findables(project, lookup), [project, lookup]);
  const found = useMemo(() => all.map((item) => ({ item, score: findScore(item, query) })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title, undefined, { numeric: true })).slice(0, 60).map(({ item }) => item), [all, query]);
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => { setIndex(0); }, [query]);
  const go = (item: Found | undefined) => {
    if (!item) return;
    close();
    navigate(item.section === 'boards' ? { section: 'boards', boardId: item.boardId, sheetId: item.sheetId, assemblyId: null } : { section: item.section, assemblyId: null });
    if (item.kind === 'part') {
      select([item.id]);
      // The page is drawn first; then it frames the part.
      window.setTimeout(() => window.dispatchEvent(new CustomEvent('rs:schematic-focus', { detail: item.id })), 60);
    } else { select([]); selectNet(item.id); }
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') setIndex((i) => Math.min(found.length - 1, i + 1));
    else if (e.key === 'ArrowUp') setIndex((i) => Math.max(0, i - 1));
    else if (e.key === 'Enter') go(found[index]);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return createPortal(<div className="schematic-find-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div className="schematic-find" role="dialog" aria-label="Find in the schematic" data-schematic-dialog onKeyDown={keys}>
      <div className="schematic-find-input"><Search size={16} /><input ref={input} placeholder="Find a part or a net: U1, R4, 10k, GND, SDA…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find" /><kbd>Esc</kbd></div>
      <div className="schematic-find-list" role="listbox">
        {found.map((item, i) => <button key={item.key} role="option" aria-selected={i === index} className={i === index ? 'active' : undefined} onPointerEnter={() => setIndex(i)} onClick={() => go(item)}>
          {item.kind === 'net' ? <Cable size={15} /> : <SchematicIcon kind={item.section === 'boards' ? 'component' : item.section === 'actuators' ? 'actuator' : item.section === 'batteries' ? 'battery' : 'module'} size={15} />}
          <b>{item.title}</b><span>{item.detail}</span><small>{item.where}</small>
        </button>)}
        {!found.length && <p>Nothing in the schematic is called that.</p>}
      </div>
    </div>
  </div>, document.body);
}
