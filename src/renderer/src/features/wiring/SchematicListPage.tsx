import { ChevronRight, MoreHorizontal, PanelsTopLeft, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { resolvedSchematicAppearance } from '@core/schematicAppearance';
import { useApp, useLookup } from '@/state/store';
import { HardwareAvatar } from '@/features/wiring/HardwareAvatar';
import { SheetThumbnail } from '@/features/wiring/SheetThumbnail';
import { editedLabel, listPage, type ListOpen, type ListPicture, type ListRow, type ListTarget } from '@/features/wiring/schematicListModel';
import type { SchematicAddKind, SchematicManageTarget } from '@/features/wiring/schematicUi';
import '@/features/wiring/schematicList.css';

interface ListPageProps { target: ListTarget; add(kind: SchematicAddKind): void; manage(target: SchematicManageTarget): void }

/** A group or a board as a list: one row per sheet, board or device, each opened with a click. */
export function SchematicListPage({ target, add, manage }: ListPageProps) {
  const project = useApp((s) => s.project)!;
  const navigate = useApp((s) => s.setSchematicView);
  const select = useApp((s) => s.select);
  const lookup = useLookup();
  const targetKey = JSON.stringify(target);
  const page = useMemo(() => listPage(project, lookup, target), [project, lookup, targetKey]);
  const open = ({ partId, ...view }: ListOpen) => {
    navigate({ section: view.section, boardId: view.boardId, sheetId: view.sheetId, assemblyId: null, list: view.list ?? null });
    select(partId ? [partId] : []);
  };
  const edited = editedLabel(page.editedAt);
  const kind = target.kind === 'devices' ? target.section : 'boards';
  const avatar = target.kind === 'sheets' ? resolvedSchematicAppearance(project, lookup, { kind: 'board', id: target.boardId }) : resolvedSchematicAppearance(project, lookup, { kind: 'group', id: kind });
  return <div className="schematic-list-page workspace-dock-scroll">
    <div className="schematic-list-inner">
      <header className="schematic-list-head">
        <HardwareAvatar appearance={avatar} size={64} className="schematic-list-avatar" />
        <div className="schematic-list-identity">
          <span className="schematic-list-eyebrow">{page.eyebrow}</span>
          <h1>{page.title}</h1>
          <p>{page.description}</p>
        </div>
        <div className="schematic-list-actions">
          {target.kind === 'sheets' && <><button className="btn sm" onClick={() => manage({ kind: 'board', boardId: target.boardId })}><MoreHorizontal size={14} />Manage board</button><button className="btn sm primary" onClick={() => add('sheet')}><Plus size={14} />New sheet</button></>}
          {target.kind === 'boards' && <button className="btn sm primary" onClick={() => add('board')}><Plus size={14} />New board</button>}
          {target.kind === 'devices' && <><button className="btn sm" onClick={() => open({ section: target.section })}><PanelsTopLeft size={14} />Open canvas</button><button className="btn sm primary" onClick={() => add(target.section === 'actuators' ? 'actuator' : target.section === 'batteries' ? 'battery' : 'module')}><Plus size={14} />Add {page.noun.toLowerCase()}</button></>}
        </div>
      </header>
      <div className="schematic-list-facts">{page.facts.map((fact) => <span key={fact}>{fact}</span>)}<span title={edited.title}>{page.editedAt ? `Last edited ${edited.text}` : 'No edit recorded'}</span></div>
      {page.sections.every((section) => !section.rows.length) ? <div className="schematic-list-empty">{page.empty}</div> : <>
        <div className="schematic-list-columns" aria-hidden="true"><span>{page.noun}</span><span>Last edited</span></div>
        {page.sections.map((section) => <section key={section.key} className="schematic-list-section" aria-label={section.title ?? page.title}>
          {section.title && <h2>{section.title}<small>{section.rows.length}</small></h2>}
          <ol className="schematic-list-rows">{section.rows.map((row) => <li key={row.key}><Row row={row} open={() => open(row.open)} /></li>)}</ol>
        </section>)}
      </>}
    </div>
  </div>;
}

function Row({ row, open }: { row: ListRow; open(): void }) {
  const edited = editedLabel(row.editedAt);
  const nav = row.open.partId ? `part:${row.open.partId}:${row.open.section}` : row.open.sheetId ? `sheet:${row.open.boardId}/${row.open.sheetId}` : row.open.boardId ? `board:${row.open.boardId}` : undefined;
  return <button className="schematic-list-row" data-nav={nav} onClick={open} title={`Open ${row.title}`}>
    <Picture picture={row.picture} />
    <span className="schematic-list-main">
      <span className="schematic-list-title"><strong>{row.title}</strong><code>{row.tag}</code></span>
      <span className="schematic-list-abstract">{row.abstract}</span>
      <span className="schematic-list-row-facts">{row.facts.map((fact) => <span key={fact}>{fact}</span>)}</span>
    </span>
    <span className={`schematic-list-edited ${row.editedAt ? '' : 'none'}`} title={edited.title}>{edited.text}</span>
    <ChevronRight size={16} className="schematic-list-go" />
  </button>;
}

function Picture({ picture }: { picture: ListPicture }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  if (picture.kind === 'sheet') return <SheetThumbnail boardId={picture.boardId} sheetId={picture.sheetId} />;
  const appearance = resolvedSchematicAppearance(project, lookup, picture.kind === 'board' ? { kind: 'board', id: picture.boardId } : { kind: 'part', id: picture.partId });
  return <span className="schematic-list-picture"><HardwareAvatar appearance={appearance} size={56} /></span>;
}
