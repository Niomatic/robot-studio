import { ChevronDown, Download, FileAxis3d, FileBox, FileCode, Ruler, ScrollText, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { MakeFormat, MakeItem } from '@core/build';
import type { SliceResult } from '@core/slicing';
import { request, useApp } from '@/state/store';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';

/** What each file of a made part is, and what it is for: said where it is chosen. */
export const FORMAT_INFO: Record<MakeFormat, { name: string; what: string; icon: LucideIcon }> = {
  stl: { name: 'STL', what: 'A mesh, for a 3D printer’s slicer', icon: FileBox },
  step: { name: 'STEP', what: 'The exact solid, for CNC and any CAD program', icon: FileAxis3d },
  dxf: { name: 'DXF', what: 'The outline a laser cuts by, 1 : 1', icon: ScrollText },
  pdf: { name: 'Drawing · PDF', what: 'Views, sizes, holes, tolerances and how it is made', icon: Ruler },
};

/** Saves one file of a made part somewhere the person chooses: the solid from the kernel, the outline and the drawing from the drawing service. */
export async function saveMadeFile(moduleId: string, format: MakeFormat): Promise<void> {
  const solid = format === 'stl' || format === 'step';
  const r = await request<{ path?: string; warning?: string }>(solid ? 'solid.export' : 'drawing.export', { moduleId, format: format === 'dxf' ? 'outline' : format });
  if (r?.path) useApp.getState().toast('info', r.warning ?? `Saved ${r.path}`);
}

/**
 * The files of one made part (brief 203): one button, and under it every format the part is written in with what
 * each is for — the slicer's G-code too, once it is sliced. Not a row of buttons a format each.
 */
export function ExportMenu({ item, slice }: { item: MakeItem; slice?: SliceResult }) {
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
    const { name, what, icon: Icon } = FORMAT_INFO[f];
    return { label: name, detail: what, icon: <Icon size={16} />, hint: `.${f}`, disabled: !desktop, run: () => void saveMadeFile(item.moduleId, f) };
  });
  if (slice && desktop) items.push('separator', { label: 'G-code', detail: `Sliced by ${slice.core === 'orcaslicer' ? 'OrcaSlicer' : 'PrusaSlicer'} — show the file`, icon: <FileCode size={16} />, run: () => void request('exports.reveal', { path: slice.path }) });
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
          setAt(at ? null : { x: r.right - 300, y: r.bottom + 4 });
        }}
      >
        <Download size={13} />
        Export
        <ChevronDown size={12} className="mk-export-chev" />
      </button>
      {at && <ContextMenu x={at.x} y={at.y} title={desktop ? `Save ${item.name} as` : 'Needs the desktop window'} items={items} close={() => setAt(null)} />}
    </>
  );
}
