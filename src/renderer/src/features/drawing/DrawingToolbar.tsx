import { ChevronDown, Circle, Crosshair, Download, Maximize, MessageSquareText, MousePointer2, Printer, RulerDimensionLine, Slash, Square, TriangleRight, Type, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { AnnotateButton } from '@/features/annotate/AnnotateButton';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import type { Tool } from './drawingModel';

/** The tools of the drawing editor, each with its key and what it does in a line (brief 211). */
export const TOOLS: { tool: Tool; icon: LucideIcon; label: string; key: string; what: string; group: number }[] = [
  { tool: 'select', icon: MousePointer2, label: 'Select', key: 'S', what: 'Pick a dimension, a note or a view, and drag it where it reads best', group: 0 },
  { tool: 'dimension', icon: RulerDimensionLine, label: 'Dimension', key: 'D', what: 'Two points for a distance, a line for its length, a circle for its diameter, an arc for its radius — then where its number goes', group: 1 },
  { tool: 'angle', icon: TriangleRight, label: 'Angle', key: 'A', what: 'Two lines that meet, then where the arc goes', group: 1 },
  { tool: 'note', icon: Type, label: 'Note', key: 'N', what: 'Text where you click', group: 2 },
  { tool: 'leader', icon: MessageSquareText, label: 'Leader note', key: 'E', what: 'A point to point at, then where the text goes', group: 2 },
  { tool: 'centre', icon: Crosshair, label: 'Centre mark', key: 'M', what: 'A circle, for its centre lines', group: 2 },
  { tool: 'line', icon: Slash, label: 'Line', key: 'L', what: 'Two points: a thin line on the sheet', group: 3 },
  { tool: 'rect', icon: Square, label: 'Rectangle', key: 'R', what: 'Two corners', group: 3 },
  { tool: 'circle', icon: Circle, label: 'Circle', key: 'C', what: 'Its centre, then its rim', group: 3 },
];

export interface ToolbarProps {
  tool: Tool;
  setTool(tool: Tool): void;
  fit(): void;
  print(): void;
  save(format: 'pdf' | 'svg' | 'dxf'): void;
  desktop: boolean;
  scale?: string;
  paper?: string;
}

/** One row over the sheet: the tools in their groups, then what is done with the whole sheet. */
export function DrawingToolbar({ tool, setTool, fit, print, save, desktop, scale, paper }: ToolbarProps) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const items: MenuItem[] = [
    { label: 'PDF', detail: 'To print, or to send to a workshop', hint: '.pdf', disabled: !desktop, run: () => save('pdf') },
    { label: 'DXF', detail: 'The sheet for a CAD or CAM program', hint: '.dxf', disabled: !desktop, run: () => save('dxf') },
    { label: 'SVG', detail: 'A picture of the sheet', hint: '.svg', disabled: !desktop, run: () => save('svg') },
  ];
  let last = 0;
  return (
    <div className="dw-toolbar" role="toolbar" aria-label="Drawing tools">
      {TOOLS.map(({ tool: t, icon: Icon, label, key, what, group }) => {
        const gap = group !== last;
        last = group;
        return (
          <span key={t} className="dw-toolslot">
            {gap && <span className="dw-sep" aria-hidden />}
            <button className={`dw-tool ${tool === t ? 'on' : ''}`} title={`${label} (${key}) — ${what}`} aria-pressed={tool === t} onClick={() => setTool(t)}>
              <Icon size={16} />
              <span>{label}</span>
            </button>
          </span>
        );
      })}
      <span className="grow" />
      {paper && scale && (
        <span className="dw-sheetname" title="The paper and the scale of the views">
          {paper} · {scale}
        </span>
      )}
      <button className="icon-btn" title="Fit the sheet (F)" onClick={fit}>
        <Maximize size={16} />
      </button>
      <button className="btn sm" title="Print the sheet at its real size (Ctrl+P)" onClick={print}>
        <Printer size={14} /> Print
      </button>
      <button
        className="btn sm"
        aria-haspopup="menu"
        title={desktop ? 'Save the sheet as a file' : 'Saving a file needs the desktop window'}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setAt(at ? null : { x: r.right - 260, y: r.bottom + 4 });
        }}
      >
        <Download size={14} /> Export <ChevronDown size={12} />
      </button>
      <span className="dw-sep" aria-hidden />
      <AnnotateButton />
      {at && <ContextMenu x={at.x} y={at.y} title="Save the drawing as" items={items} close={() => setAt(null)} />}
    </div>
  );
}
