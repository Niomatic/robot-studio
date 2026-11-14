import { Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { projectBoards } from '@core/boards';
import { boardSheets } from '@core/schematicSheets';
import { useApp } from '@/state/store';
import { SchematicIcon } from '@/features/wiring/SchematicIcons';
import type { SchematicDocument } from '@/features/wiring/schematicUi';

/** Open documents are local view state; device groups never acquire editable sheets. */
export function SheetTabs({ current, addSheet }: { current: SchematicDocument | null; addSheet(): void }) {
  const project = useApp((s) => s.project)!;
  const navigate = useApp((s) => s.setSchematicView);
  const select = useApp((s) => s.select);
  const [opened, setOpened] = useState<SchematicDocument[]>([]);
  const seenBoards = useRef(new Set<string>());
  useEffect(() => {
    if (!current) return;
    if (current.section === 'boards' && !seenBoards.current.has(current.boardId!)) {
      seenBoards.current.add(current.boardId!);
      const pages = boardSheets(project, current.boardId).map((sheet): SchematicDocument => ({ ...current, key: `board:${current.boardId}:${sheet.id}`, name: sheet.name, sheetId: sheet.id }));
      setOpened((items) => [...items, ...pages.filter((page) => !items.some((item) => item.key === page.key))]);
      return;
    }
    setOpened((items) => items.some((item) => item.key === current.key) ? items.map((item) => item.key === current.key ? current : item) : [...items, current]);
  }, [current?.key, current?.name, current?.parent]);
  const tabs = opened.flatMap((item) => {
    if (item.section !== 'boards') {
      if (item.assemblyId && !project.assemblies.some((assembly) => assembly.id === item.assemblyId)) return [];
      return [{ ...item, name: item.assemblyId ? project.assemblies.find((assembly) => assembly.id === item.assemblyId)!.name : item.name }];
    }
    const board = projectBoards(project).find((board) => board.id === item.boardId);
    const sheet = board && boardSheets(project, board.id).find((sheet) => sheet.id === item.sheetId);
    return board && sheet ? [{ ...item, name: sheet.name, parent: board.name }] : [];
  });
  const open = (item: SchematicDocument) => { select([]); navigate({ section: item.section, boardId: item.boardId, sheetId: item.sheetId, assemblyId: item.assemblyId ?? null }); };
  const close = (item: SchematicDocument) => {
    const remaining = tabs.filter((tab) => tab.key !== item.key);
    if (current?.key === item.key) {
      if (remaining.length) open(remaining[remaining.length - 1]);
      else { select([]); navigate({ section: 'overview' }); }
    }
    setOpened(remaining);
  };
  if (!tabs.length && !current) return null;
  return <div className="schematic-sheet-tabs" role="tablist" aria-label="Open electrical documents">{tabs.map((item) => <div className={`schematic-sheet-tab ${current?.key === item.key ? 'active' : ''}`} key={item.key}><button role="tab" aria-selected={current?.key === item.key} title={`${item.parent} / ${item.name}`} onClick={() => open(item)}><SchematicIcon kind={item.section === 'boards' ? 'sheet' : item.section} size={13} /><span>{item.section === 'boards' ? `${item.parent} / ${item.name}` : item.assemblyId ? `${item.parent} / ${item.name}` : item.name}</span></button><button className="tab-close" title={`Close ${item.name}`} aria-label={`Close ${item.name}`} onClick={() => close(item)}><X size={11} /></button></div>)}{current?.section === 'boards' && <button className="tab-add" title="Add a schematic sheet to this board" onClick={addSheet}><Plus size={14} /></button>}</div>;
}
