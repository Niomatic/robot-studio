import { useEffect, useState } from 'react';
import type { DrawingData, ViewCurves } from '@core/drawing/sheet';
import type { Sheet } from '@core/drawing/types';
import { fileName } from '@core/package/format';
import type { Vec2 } from '@core/types';
import { useAnnotatePlace } from '@/features/annotate/targets';
import { dispatch, request, useApp } from '@/state/store';
import { DrawingCanvas } from './DrawingCanvas';
import { annotationOf, VIEW_NAMES, type Drawn, type Tool } from './drawingModel';
import { DrawingPanel } from './DrawingPanel';
import { DrawingToolbar, TOOLS } from './DrawingToolbar';
import { printSheet } from './print';
import './drawing.css';

/**
 * A made part's manufacturing drawing, seen and edited in a window of its own (brief 211): the sheet the drawing tool
 * makes from the part's solid, with every size measured from it; the tools to add a dimension, a note or a line, to move
 * what the drawing put and hide what is not wanted, to set the paper, the scale and the views; and to print it or save it.
 */
export function DrawingWindow({ moduleId }: { moduleId: string }) {
  const def = useApp((s) => s.project?.customModules.find((m) => m.id === moduleId));
  const projection = useApp((s) => s.project?.projection ?? 'first');
  const desktop = useApp((s) => !!s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [selected, select] = useState<string | null>(null);
  const [fits, setFits] = useState(0);
  const [pointer, setPointer] = useState<{ sheet: Vec2; view?: string; p?: Vec2; snap?: string } | null>(null);
  // A note written here is about this drawing: the part's file, which holds its setup.
  useAnnotatePlace('build', { source: () => ({ kind: 'file', label: `The drawing of ${def?.name ?? moduleId}${selected ? ` · ${selected.replace(/^(item|auto|view):/, '')}` : ''}`, path: `custom/${fileName(moduleId)}.json` }) });

  // Drawn again whenever the part changes — its shape, how it is made, its drawing's setup — or the project's projection.
  useEffect(() => {
    if (!def) return;
    let live = true;
    void request<{ sheet: Sheet; data: DrawingData; curves: ViewCurves }>('drawing.view', { moduleId }).then((r) => {
      if (!live) return;
      if (!r) return setFailed('The drawing could not be made — the reason is in the message above.');
      setFailed(null);
      setDrawn({ data: r.data, width: r.sheet.width, height: r.sheet.height, marks: r.sheet.marks, curves: r.curves });
    });
    return () => {
      live = false;
    };
  }, [def, projection, moduleId]);

  // What is picked goes when it is no longer on the sheet.
  useEffect(() => {
    if (!drawn || !selected) return;
    const there = selected.startsWith('item:') ? drawn.data.items.some((i) => `item:${i.item.id}` === selected) : selected.startsWith('auto:') ? !!annotationOf(drawn.data, selected.slice(5)) && !annotationOf(drawn.data, selected.slice(5))!.hidden : selected.startsWith('view:') ? drawn.data.views.some((v) => `view:${v.id}` === selected) : false;
    if (!there) select(null);
  }, [drawn, selected]);

  const remove = () => {
    if (!selected) return;
    if (selected.startsWith('item:')) void dispatch({ type: 'drawing.remove', id: moduleId, items: [selected.slice(5)] });
    else if (selected.startsWith('auto:')) void dispatch({ type: 'drawing.annotation', id: moduleId, key: selected.slice(5), hidden: true });
    else if (selected.startsWith('view:') && selected !== 'view:main') void dispatch({ type: 'drawing.sheet', id: moduleId, hide: [...(drawn?.data.hidden_views ?? []), selected.slice(5)] });
    select(null);
  };
  const print = () => drawn && printSheet({ width: drawn.width, height: drawn.height, marks: drawn.marks }, `${drawn.data.name} — ${drawn.data.module}`);
  const save = async (format: 'pdf' | 'svg' | 'dxf') => {
    const r = await request<{ path?: string }>('drawing.export', { moduleId, format });
    if (r?.path) toast('info', `Saved ${r.path}`);
  };

  // The tools' keys, the editor's own: taken before the window's (they would add a part, or open the details).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        e.stopPropagation();
        return print();
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tool = TOOLS.find((x) => x.key === e.key.toUpperCase());
      if (tool) {
        e.preventDefault();
        e.stopPropagation();
        return setTool(tool.tool);
      }
      if (e.key === 'f' || e.key === 'F') {
        e.stopPropagation();
        return setFits((n) => n + 1);
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        return remove();
      }
      if (e.key === 'Escape' && (tool !== 'select' || selected)) {
        e.stopPropagation();
        if (selected) select(null);
        else setTool('select');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  if (!def) return <div className="dw-missing">{moduleId} is no longer a part of this project.</div>;
  const hint = TOOLS.find((t) => t.tool === tool)!;
  const where = pointer ? (pointer.view && pointer.p ? `${VIEW_NAMES[pointer.view]} view · x ${pointer.p[0].toFixed(2)} · y ${pointer.p[1].toFixed(2)} from its corner 0${pointer.snap ? ` · ${pointer.snap}` : ''}` : `Sheet · x ${pointer.sheet[0].toFixed(1)} · y ${pointer.sheet[1].toFixed(1)}`) : '';
  return (
    <div className="dw">
      <DrawingToolbar tool={tool} setTool={setTool} fit={() => setFits((n) => n + 1)} print={print} save={(f) => void save(f)} desktop={desktop} scale={drawn?.data.scale} paper={drawn?.data.sheet} />
      <div className="dw-body">
        {drawn ? (
          <DrawingCanvas moduleId={moduleId} drawn={drawn} tool={tool} selected={selected} select={select} onPointer={setPointer} fitKey={`${drawn.data.sheet}·${fits}`} />
        ) : (
          <div className="dw-wait">{failed ?? 'Drawing the part from its solid…'}</div>
        )}
        {drawn && <DrawingPanel moduleId={moduleId} drawn={drawn} selected={selected} select={select} />}
      </div>
      <footer className="dw-status">
        <span className="dw-hint">
          <b>{hint.label}</b> — {hint.what}
          {tool !== 'select' && ' · Esc to stop'}
        </span>
        <span className="grow" />
        {drawn && drawn.data.warnings.length > 0 && <span className="dw-warncount">{drawn.data.warnings.length} to look at</span>}
        <span className="dw-where">{where}</span>
      </footer>
    </div>
  );
}
