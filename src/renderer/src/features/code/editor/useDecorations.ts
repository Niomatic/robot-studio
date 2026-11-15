import { useEffect } from 'react';
import { fileLinks } from '@core/codeLinks';
import { makeLookup } from '@core/project';
import { useApp } from '@/state/store';
import { monaco } from '../monaco';
import { runsOf } from '../model/lineAuthors';
import { place, runAction } from '../ide/actions';
import { useCode } from '../ide/codeStore';
import { refKey, sameRef, type SourceRef } from './sources';

/** The line a controller's program starts on: setup() of a sketch, the main guard of a Python script. */
const startLine = (text: string, path: string): number => {
  const lines = text.split('\n');
  const i = /\.py$/i.test(path) ? lines.findIndex((l) => /^if __name__ == ["']__main__["']\s*:/.test(l)) : lines.findIndex((l) => /^\s*void\s+setup\s*\(\s*\)/.test(l));
  return i + 1;
};

/**
 * The gutter of the open file, as JetBrains draws it: a bar beside each line an agent changed
 * (teal) or the person changed (blue) in this session, bookmarks, a mark where a step of a
 * motion points, and the upload mark beside where the program starts. A click on a mark acts.
 */
export function useDecorations(active: SourceRef | null): void {
  const marks = useCode((s) => (active ? s.authors[refKey(active)]?.marks : undefined));
  const bookmarks = useCode((s) => s.bookmarks);
  const project = useApp((s) => s.project);
  const catalog = useApp((s) => s.catalog);
  const theme = useApp((s) => s.theme);

  useEffect(() => {
    const editor = place.editor;
    const model = editor?.getModel();
    if (!editor || !model || !active || !project) return;
    const decorations: monaco.editor.IModelDeltaDecoration[] = [];
    const glyph = new Map<number, () => void>();
    const lines = model.getLineCount();
    const line = (n: number) => new monaco.Range(Math.min(n, lines), 1, Math.min(n, lines), 1);
    const css = getComputedStyle(document.documentElement);
    const ruler = { agent: css.getPropertyValue('--agent').trim(), me: css.getPropertyValue('--accent').trim() };

    for (const run of runsOf(marks ?? [])) {
      if (run.from > lines) continue;
      decorations.push({
        range: new monaco.Range(run.from, 1, Math.min(run.to, lines), 1),
        options: { isWholeLine: true, linesDecorationsClassName: `ide-change ${run.who}`, overviewRuler: { color: ruler[run.who], position: monaco.editor.OverviewRulerLane.Left }, hoverMessage: { value: run.who === 'agent' ? 'Changed by an agent — the Agent tool window shows what, and can put it back' : 'Changed by you in this session' } },
      });
    }
    for (const b of bookmarks.filter((x) => sameRef(x, active))) {
      decorations.push({ range: line(b.line), options: { glyphMarginClassName: 'ide-glyph bookmark', glyphMarginHoverMessage: { value: 'Bookmark — F11 takes it off' } } });
      glyph.set(b.line, () => useCode.getState().toggleBookmark());
    }
    const text = model.getValue();
    const lookup = makeLookup(project, (id) => catalog.find((m) => m.id === id));
    const byLine = new Map<number, { motionId: string; text: string }[]>();
    for (const m of fileLinks(project, lookup, active.partId, active.path, text).motions) {
      byLine.set(m.line, [...(byLine.get(m.line) ?? []), { motionId: m.motionId, text: `**${m.motion}** · ${m.step}` }]);
    }
    for (const [n, steps] of byLine) {
      decorations.push({ range: line(n), options: { glyphMarginClassName: 'ide-glyph motion', glyphMarginHoverMessage: { value: `${steps.map((s) => s.text).join('  \n')}  \nA click opens it in Motion` } } });
      glyph.set(n, () => {
        const s = useApp.getState();
        s.setWorkspace('motion');
        s.setPlayingMotion(steps[0].motionId);
      });
    }
    const start = startLine(text, active.path);
    if (start > 0) {
      const python = /\.py$/i.test(active.path);
      decorations.push({ range: line(start), options: { glyphMarginClassName: 'ide-glyph run', glyphMarginHoverMessage: { value: python ? `Run ${active.path} here — Shift+F10` : `Upload to ${active.partId} — Shift+F10` } } });
      glyph.set(start, () => runAction(python ? 'runPython' : 'upload'));
    }

    const collection = editor.createDecorationsCollection(decorations);
    const clicks = editor.onMouseDown((e) => {
      if (e.target.type !== monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN || !e.target.position) return;
      glyph.get(e.target.position.lineNumber)?.();
    });
    return () => {
      clicks.dispose();
      collection.clear();
    };
  }, [active?.partId, active?.path, marks, bookmarks, project, catalog, theme]);
}
