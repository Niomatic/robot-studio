import { Blocks, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { applyCommand } from '@core/commands';
import type { DesignBlock, blockSummary } from '@core/designBlocks';
import { createProject, makeLookup } from '@core/project';
import { request, useApp, useLibraryLookup } from '@/state/store';
import { useAnswer } from '@/features/library/useAnswer';
import { SheetThumbnail } from '@/features/wiring/SheetThumbnail';
import '@/features/wiring/designBlocks.css';

type Summary = ReturnType<typeof blockSummary>;

const day = (iso: string) => { const at = new Date(iso); return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };

/** What a block holds, in one line: its parts, its connections, the supplies it joins. */
export const blockLine = (block: Summary) => [
  `${block.parts} part${block.parts === 1 ? '' : 's'}`,
  `${block.connections} connection${block.connections === 1 ? '' : 's'}`,
  ...(block.supplies.length ? [`joins ${block.supplies.join(', ')}`] : []),
].join(' · ');

/** A block drawn as it will be placed: its own small project, its symbols and wires in miniature. */
export function DesignBlockPreview({ block }: { block: DesignBlock }) {
  const library = useLibraryLookup();
  const view = useMemo(() => {
    try {
      const project = applyCommand(createProject(block.name), { type: 'schematic.block.place', block, boardId: 'PCB1', sheetId: 'SCH1', at: { x: 0, y: 0 } }, library).project;
      return { project, lookup: makeLookup(project, library) };
    } catch { return null; }
  }, [block, library]);
  return <div className="design-block-preview">{view ? <SheetThumbnail boardId="PCB1" sheetId="SCH1" of={view} /> : <span className="kicad-note">It cannot be drawn here: a module it needs is missing.</span>}</div>;
}

/**
 * The design blocks kept on this computer, to place one (brief 166, S3f): searched, each with what it holds, the one chosen drawn
 * as it will be placed. A block can be deleted from here, after a second click.
 */
export function DesignBlockPicker({ onChange }: { onChange(id: string | null): void }) {
  const [rev, setRev] = useState(0);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const list = useAnswer<{ blocks: Summary[]; unreadable: string[] }>('blocks.list', { rev });
  const block = useAnswer<DesignBlock>('blocks.get', picked ? { id: picked, rev } : null);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (list.answer?.blocks ?? []).filter((item) => words.every((word) => `${item.name} ${item.description} ${item.from ?? ''}`.toLowerCase().includes(word)));
  const pick = (id: string | null) => { setPicked(id); setConfirm(false); onChange(id); };
  const remove = async () => {
    if (!picked) return;
    if (!confirm) { setConfirm(true); return; }
    if (await request('blocks.remove', { id: picked })) { useApp.getState().toast('info', 'The design block was deleted from this computer.'); pick(null); setRev((n) => n + 1); }
  };
  const chosen = list.answer?.blocks.find((item) => item.id === picked);
  return (
    <div className="design-block-picker">
      <div className="kicad-search"><Search size={15} /><input data-autofocus aria-label="Search design blocks" placeholder="Search the blocks kept on this computer…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      <div className="design-block-list" role="listbox" aria-label="Design blocks">
        {shown.map((item) => <button type="button" role="option" aria-selected={picked === item.id} key={item.id} className={`design-block-row${picked === item.id ? ' active' : ''}`} onClick={() => pick(item.id)}>
          <Blocks size={16} />
          <span><b>{item.name}</b><small>{blockLine(item)}</small></span>
          <em>{item.from ? `From ${item.from}` : ''}{item.savedAt ? ` · ${day(item.savedAt)}` : ''}</em>
        </button>)}
        {list.waiting && <p className="kicad-note">Reading the blocks…</p>}
        {list.problem && <p className="kicad-note">{list.problem}</p>}
        {list.answer && !list.answer.blocks.length && <p className="kicad-note">No design block is kept on this computer yet. Select symbols on a sheet, right-click and choose Save as design block…</p>}
        {list.answer && !!list.answer.blocks.length && !shown.length && <p className="kicad-note">No block holds every word of “{query.trim()}”.</p>}
        {!!list.answer?.unreadable.length && <p className="kicad-note">{list.answer.unreadable.length} file{list.answer.unreadable.length > 1 ? 's' : ''} in the blocks folder {list.answer.unreadable.length > 1 ? 'are' : 'is'} not a block this version reads: {list.answer.unreadable.join(', ')}.</p>}
      </div>
      {chosen && <div className="design-block-detail">
        {block.answer ? <DesignBlockPreview block={block.answer} /> : <div className="design-block-preview" />}
        <div>
          <strong>{chosen.name}</strong>
          {chosen.description && <p>{chosen.description}</p>}
          <small>{blockLine(chosen)}{chosen.carries ? ` · brings ${chosen.carries} module${chosen.carries > 1 ? 's' : ''} of its own` : ''}</small>
          <button type="button" className={`btn sm ${confirm ? 'danger' : 'ghost'}`} onClick={() => void remove()}><Trash2 size={13} />{confirm ? 'Delete it from this computer' : 'Delete…'}</button>
        </div>
      </div>}
    </div>
  );
}
