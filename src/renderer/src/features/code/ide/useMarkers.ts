import { useEffect, useState } from 'react';
import { monaco } from '../monaco';
import { refOfUri, type SourceRef } from '../editor/sources';

export interface Problem extends SourceRef {
  line: number;
  column: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
  source: string;
}

const severityOf = (s: monaco.MarkerSeverity): Problem['severity'] => (s === monaco.MarkerSeverity.Error ? 'error' : s === monaco.MarkerSeverity.Warning ? 'warning' : 'info');

/** Every message under the project's source files (clangd's and the compiler's), kept current as they change. */
export function useMarkers(): Problem[] {
  const read = () =>
    monaco.editor.getModelMarkers({}).flatMap((m) => {
      const ref = refOfUri(m.resource);
      return ref && m.severity >= monaco.MarkerSeverity.Info ? [{ ...ref, line: m.startLineNumber, column: m.startColumn, message: m.message, severity: severityOf(m.severity), source: m.source ?? m.owner }] : [];
    });
  const [markers, setMarkers] = useState<Problem[]>(read);
  useEffect(() => {
    const sub = monaco.editor.onDidChangeMarkers(() => setMarkers(read()));
    setMarkers(read());
    return () => sub.dispose();
  }, []);
  return markers;
}
