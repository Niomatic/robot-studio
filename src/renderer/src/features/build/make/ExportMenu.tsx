import { Archive, ChevronDown, CircuitBoard, DraftingCompass, Download, FileAxis3d, FileBox, FileCode, Layers, ListChecks, Network, Package, PenTool, Ruler, ScrollText, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { MAKE_FORMATS, type MakeFormat, type MakeFormatInfo, type MakeItem } from '@core/build';
import { slicerName, type SliceResult } from '@core/slicing';
import { request, useApp } from '@/state/store';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';

const ICONS: Record<MakeFormat, LucideIcon> = {
  stl: FileBox,
  '3mf': Package,
  step: FileAxis3d,
  dxf: ScrollText,
  svg: PenTool,
  pdf: Ruler,
  'drawing-dxf': DraftingCompass,
  gerber: Layers,
  odb: Archive,
  ipc2581: FileCode,
  netlist: Network,
  kicad: CircuitBoard,
  assembly: ListChecks,
};

/** What each file of a made part is, and what it is for (`@core/build`), with its icon: said where it is chosen. */
export const FORMAT_INFO = Object.fromEntries(Object.entries(MAKE_FORMATS).map(([f, info]) => [f, { ...info, icon: ICONS[f as MakeFormat] }])) as Record<MakeFormat, MakeFormatInfo & { icon: LucideIcon }>;

/**
 * Saves one file of a made part somewhere the person chooses (brief 211): the solid or its mesh from the kernel, the
 * outline and the drawing from the drawing service, a circuit board's files from its design — KiCad's where it writes them.
 */
export async function saveMadeFile(item: Pick<MakeItem, 'moduleId' | 'boardId' | 'name'>, format: MakeFormat): Promise<void> {
  const { from } = MAKE_FORMATS[format];
  const { toast } = useApp.getState();
  if (from === 'board') toast('info', `Writing ${item.name}'s ${MAKE_FORMATS[format].name}…`);
  const r =
    from === 'solid'
      ? await request<{ path?: string }>('solid.export', { moduleId: item.moduleId, format })
      : from === 'outline'
        ? await request<{ path?: string; warning?: string }>('drawing.export', { moduleId: item.moduleId, format: format === 'dxf' ? 'outline' : 'outline-svg' })
        : from === 'drawing'
          ? await request<{ path?: string }>('drawing.export', { moduleId: item.moduleId, format: format === 'pdf' ? 'pdf' : 'dxf' })
          : await request<{ path?: string; warnings?: string[] }>('board.files', { boardId: item.boardId, format });
  const said = r && 'warning' in r && typeof r.warning === 'string' ? r.warning : undefined;
  if (r?.path) toast('info', said ?? `Saved ${r.path}`);
}

/**
 * The files of one made part (briefs 203, 211): one button, and under it the formats its process is made from, each
 * with what it is for — the slicer's G-code too, once it is sliced; a circuit board's, those of a board house.
 */
export function ExportMenu({ item, slice }: { item: Pick<MakeItem, 'moduleId' | 'boardId' | 'name' | 'formats'>; slice?: SliceResult }) {
  const desktop = useApp((s) => s.info?.desktop);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  if (!item.formats.length) {
    return (
      <span className="mk-nofile" title="Drawn from simple shapes, not as an exact solid: no file can be written for it">
        No exact solid
      </span>
    );
  }
  const items: MenuItem[] = item.formats.map((f) => {
    const { name, what, ext, icon: Icon } = FORMAT_INFO[f];
    return { label: name, detail: what, icon: <Icon size={16} />, hint: ext.replace(/^-[a-z0-9]+(?=\.)/, ''), disabled: !desktop, run: () => void saveMadeFile(item, f) };
  });
  if (slice && desktop) items.push('separator', { label: 'G-code', detail: `Sliced by ${slicerName(slice.core)} — show the file`, icon: <FileCode size={16} />, run: () => void request('exports.reveal', { path: slice.path }) });
  return (
    <>
      <button
        className="btn sm mk-export"
        aria-haspopup="menu"
        aria-expanded={!!at}
        title={desktop ? `Save ${item.name}'s files` : 'Saving one file needs the desktop window — Export make files writes them all'}
        onClick={(e) => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          setAt(at ? null : { x: r.right - 320, y: r.bottom + 4 });
        }}
      >
        <Download size={13} />
        Export
        <ChevronDown size={12} className="mk-export-chev" />
      </button>
      {at && <ContextMenu x={at.x} y={at.y} title={desktop ? (item.boardId ? `${item.name} — for the board house` : `Save ${item.name} as`) : 'Needs the desktop window'} items={items} close={() => setAt(null)} />}
    </>
  );
}
