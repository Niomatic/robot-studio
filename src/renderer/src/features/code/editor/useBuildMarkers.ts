import { useEffect } from 'react';
import { useApp } from '@/state/store';
import { monaco } from '../monaco';
import { ensureModel, refOfUri } from './sources';

/** The compiler's messages of each controller's last build, as markers under the files they point at. */
export function useBuildMarkers(): void {
  const results = useApp((s) => s.firmware?.results);
  const projectId = useApp((s) => s.project?.id);
  useEffect(() => {
    const touched = new Set<string>();
    for (const [partId, result] of Object.entries(results ?? {})) {
      const byFile = new Map<string, monaco.editor.IMarkerData[]>();
      for (const d of result.diagnostics ?? []) {
        const list = byFile.get(d.file) ?? [];
        list.push({ startLineNumber: Math.max(1, d.line), startColumn: d.column ?? 1, endLineNumber: Math.max(1, d.line), endColumn: 10_000, message: d.message, source: 'compiler', severity: d.severity === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning });
        byFile.set(d.file, list);
      }
      for (const [path, markers] of byFile) {
        const model = ensureModel({ partId, path });
        if (!model) continue;
        monaco.editor.setModelMarkers(model, 'build', markers.map((m) => ({ ...m, endColumn: model.getLineMaxColumn(Math.min(m.endLineNumber, model.getLineCount())) })));
        touched.add(model.uri.toString());
      }
    }
    // A file whose messages are gone loses its markers.
    for (const m of monaco.editor.getModelMarkers({ owner: 'build' })) {
      if (refOfUri(m.resource) && !touched.has(m.resource.toString())) monaco.editor.setModelMarkers(monaco.editor.getModel(m.resource)!, 'build', []);
    }
  }, [results, projectId]);
}
