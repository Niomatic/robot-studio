import { ChevronDown, Layers, MoreHorizontal, Plus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { boardOfPart, projectBoards } from '@core/boards';
import { electricalRole, partsForElectricalRole } from '@core/electricalRole';
import { boardSheets } from '@core/schematicSheets';
import { resolvedSchematicAppearance } from '@core/schematicAppearance';
import type { PartInstance } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { SchematicIcon } from '@/features/wiring/SchematicIcons';
import { HardwareAvatar } from '@/features/wiring/HardwareAvatar';
import { schematicDocument, schematicDocumentParts, type SchematicAddKind, type SchematicManageTarget } from '@/features/wiring/schematicUi';

interface SheetNavigatorProps { add(kind?: SchematicAddKind): void; manage(target: SchematicManageTarget): void; organize(): void }
type GroupKind = 'boards' | 'actuators' | 'batteries' | 'modules';

/** A row that folds: its chevron alone opens and closes it, its name opens its list page. */
function FoldRow({ className, open, name, active, toggle, show, nav, children }: { className: string; open: boolean; name: string; active: boolean; toggle(): void; show(): void; nav: string; children: ReactNode }) {
  return <div className={`schematic-tree-head ${className}-head`} data-nav={nav}>
    <button className={`tree-toggle ${open ? '' : 'folded'}`} aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`} title={open ? 'Collapse' : 'Expand'} onClick={toggle}><ChevronDown size={11} /></button>
    <button className={`schematic-tree-row ${className}-row ${active ? 'active' : ''}`} title={`Show everything in ${name}`} onClick={show}>{children}</button>
  </div>;
}

/** The four electrical groups organise shared boards, pages and devices without copying them. */
export function SheetNavigator({ add, manage, organize }: SheetNavigatorProps) {
  const project = useApp((s) => s.project)!;
  const boardId = useApp((s) => s.boardId);
  const sheetId = useApp((s) => s.schematicSheetId);
  const section = useApp((s) => s.schematicSection);
  const assemblyId = useApp((s) => s.schematicAssemblyId);
  const list = useApp((s) => s.schematicList);
  const selection = useApp((s) => s.selection);
  const navigate = useApp((s) => s.setSchematicView);
  const select = useApp((s) => s.select);
  const lookup = useLookup();
  const [open, setOpen] = useState(true);
  const [groups, setGroups] = useState(new Set(['boards']));
  const [expanded, setExpanded] = useState(new Set(boardId ? [boardId] : [projectBoards(project)[0].id]));
  const boards = projectBoards(project);
  const actuators = partsForElectricalRole(project, lookup, 'actuator');
  const batteries = partsForElectricalRole(project, lookup, 'battery');
  const modules = partsForElectricalRole(project, lookup, 'module');
  const unassigned = project.parts.filter((part) => electricalRole(lookup(part.moduleId)) === 'component' && boardOfPart(project, part.id) === null);
  const document = list ? null : schematicDocument(project, section, boardId, sheetId, assemblyId);
  const local = document ? schematicDocumentParts(project, lookup, document) : [];
  useEffect(() => {
    // A list page is opened by a name, and folding is the chevron's alone: only a drawing unfolds its way.
    if (section === 'overview' || list) return;
    setGroups((items) => items.has(section) ? items : new Set([...items, section]));
    const ids = section === 'boards' && boardId ? [boardId] : [];
    setExpanded((items) => ids.every((id) => items.has(id)) ? items : new Set([...items, ...ids]));
  }, [section, boardId, assemblyId, list, JSON.stringify(selection)]);
  const toggle = (set: Set<string>, key: string, update: (value: Set<string>) => void) => { const next = new Set(set); if (next.has(key)) next.delete(key); else next.add(key); update(next); };
  const openSheet = (id: string, sheet: string) => { select([]); navigate({ section: 'boards', boardId: id, sheetId: sheet, assemblyId: null }); };
  const showList = (kind: GroupKind, board?: string) => { select([]); navigate({ section: kind, ...(board ? { boardId: board } : {}), assemblyId: null, list: board ? 'board' : 'group' }); };
  const focus = (part: PartInstance, kind: 'actuators' | 'batteries' | 'modules') => {
    navigate({ section: kind, assemblyId: null });
    select([part.id]);
    window.dispatchEvent(new CustomEvent('rs:schematic-focus', { detail: part.id }));
  };
  const device = (part: PartInstance, kind: 'actuators' | 'batteries' | 'modules') => <div className="schematic-tree-entry" key={part.id} data-nav={`part:${part.id}:${kind}`}>
    <button className={`schematic-tree-row ${kind === 'actuators' ? 'device-row' : 'module-row'} ${selection.includes(part.id) && section === kind && !list ? 'active' : ''}`} title={`${part.id} · ${part.name}`} onClick={() => focus(part, kind)}><HardwareAvatar appearance={resolvedSchematicAppearance(project, lookup, { kind: 'part', id: part.id })} size={24} /><span className="tree-name">{part.id} · {part.name}</span></button>
    <button className="icon-btn" title={`Manage ${part.id}`} aria-label={`Manage ${part.id}`} onClick={() => manage({ kind: 'part', partId: part.id })}><MoreHorizontal size={14} /></button>
  </div>;
  const groupHeader = (kind: GroupKind, name: string, count: number) => <FoldRow className="group" nav={`group:${kind}`} open={groups.has(kind)} name={name} active={list === 'group' && section === kind} toggle={() => toggle(groups, kind, setGroups)} show={() => showList(kind)}>
    <HardwareAvatar appearance={resolvedSchematicAppearance(project, lookup, { kind: 'group', id: kind })} size={21} /><span className="tree-name">{name}</span><span className="tree-count">{count}</span>
  </FoldRow>;
  return <aside className={`schematic-nav ${open ? '' : 'folded'}`}>
    <button className="schematic-panel-heading" aria-expanded={open} onClick={() => setOpen(!open)}><Layers size={14} /><span>Electronics</span><ChevronDown size={13} /></button>
    {open && <><div className="schematic-tree-scroll">
      <button data-nav="overview" className={`schematic-tree-row ${section === 'overview' ? 'active' : ''}`} onClick={() => { select([]); navigate({ section: 'overview' }); }}><Layers size={15} /><span className="tree-name">System overview</span></button>
      <section className="schematic-tree-group">{groupHeader('boards', 'Control boards', boards.length)}{groups.has('boards') && <>
        {boards.map((board) => <div key={board.id}><div className="schematic-tree-entry"><FoldRow className="board" nav={`board:${board.id}`} open={expanded.has(board.id)} name={board.name} active={list === 'board' && section === 'boards' && boardId === board.id} toggle={() => toggle(expanded, board.id, setExpanded)} show={() => showList('boards', board.id)}><HardwareAvatar appearance={resolvedSchematicAppearance(project, lookup, { kind: 'board', id: board.id })} size={23} /><span className="tree-name">{board.name}</span><span className="tree-count">{boardSheets(project, board.id).length}</span></FoldRow><button className="icon-btn" aria-label={`Manage ${board.name}`} title="Manage board" onClick={() => manage({ kind: 'board', boardId: board.id })}><MoreHorizontal size={14} /></button></div>{expanded.has(board.id) && boardSheets(project, board.id).map((sheet) => <div className="schematic-tree-entry" key={sheet.id} data-nav={`sheet:${board.id}/${sheet.id}`}><button className={`schematic-tree-row sheet-row ${section === 'boards' && boardId === board.id && document?.sheetId === sheet.id ? 'active' : ''}`} onClick={() => openSheet(board.id, sheet.id)}><SchematicIcon kind="sheet" size={13} /><span className="tree-name">{sheet.name}</span></button><button className="icon-btn" title="Manage sheet" aria-label={`Manage ${sheet.name}`} onClick={() => manage({ kind: 'sheet', boardId: board.id, sheetId: sheet.id })}><MoreHorizontal size={14} /></button></div>)}</div>)}
        {!!unassigned.length && <button className="schematic-tree-row module-row" onClick={organize}><SchematicIcon kind="component" size={14} /><span className="tree-name">Organize components</span><span className="tree-count">{unassigned.length}</span></button>}
      </>}</section>
      <section className="schematic-tree-group">{groupHeader('actuators', 'Actuators', actuators.length)}{groups.has('actuators') && <>{!actuators.length && <div className="schematic-catalog-note">Add an actuator to begin.</div>}{actuators.map((part) => device(part, 'actuators'))}</>}</section>
      <section className="schematic-tree-group">{groupHeader('batteries', 'Batteries', batteries.length)}{groups.has('batteries') && <>{!batteries.length && <div className="schematic-catalog-note">Add a battery to begin.</div>}{batteries.map((part) => device(part, 'batteries'))}</>}</section>
      <section className="schematic-tree-group">{groupHeader('modules', 'Modules', modules.length)}{groups.has('modules') && <>{!modules.length && <div className="schematic-catalog-note">Add a purchased module to begin.</div>}{modules.map((part) => device(part, 'modules'))}</>}</section>
      {document && document.section !== 'actuators' && local.length > 0 && <details className="schematic-component-index" open><summary>{document.section === 'boards' ? 'Components on this sheet' : 'Devices in this workspace'}</summary>{local.map((part) => <div className="schematic-tree-entry" key={part.id} data-nav={`part:${part.id}:${document.section}`}><button className={`schematic-tree-row ${selection.includes(part.id) ? 'active' : ''}`} title={`${part.id} · ${part.name}`} onClick={() => { select([part.id]); window.dispatchEvent(new CustomEvent('rs:schematic-focus', { detail: part.id })); }}><code>{part.id}</code><span className="tree-name">{part.name}</span></button><button className="icon-btn" aria-label={`Manage component ${part.id}`} title="Manage part" onClick={() => manage({ kind: 'part', partId: part.id })}><MoreHorizontal size={14} /></button></div>)}</details>}
    </div><div className="schematic-tree-add"><button className="btn sm" onClick={() => add()}><Plus size={14} />Add to electronics</button></div></>}
  </aside>;
}
