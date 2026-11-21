import { CircleAlert, TriangleAlert } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { BuildDiagnostic } from '@core/protocol';
import { useApp } from '@/state/store';

interface BuildOutputProps {
  partId: string;
  /** Jump to the place a compiler message points at. */
  onReveal(d: BuildDiagnostic): void;
  autoScroll?: boolean;
}

/** Compiler messages and the raw toolchain log for one controller. Hidden until there is something to show. */
export function BuildOutput({ partId, onReveal, autoScroll = true }: BuildOutputProps) {
  const job = useApp((s) => s.firmware?.job ?? null);
  const result = useApp((s) => s.firmware?.results[partId]);
  const jobLog = useApp((s) => s.jobLog);
  const end = useRef<HTMLDivElement>(null);

  // While a job runs its live output is shown; afterwards the stored result of this controller.
  const live = job && (job.partId === undefined || job.partId === partId) ? job : null;
  const log = live ? (jobLog.jobId === live.id ? jobLog.text : '') : (result?.log ?? '');
  const diagnostics = live ? [] : (result?.diagnostics ?? []);

  useEffect(() => {
    if (live && autoScroll) end.current?.scrollIntoView({ block: 'end' });
  }, [log, live, autoScroll]);

  if (!live && !result) return null;
  return (
    <div className="build-output">
      {diagnostics.map((d, i) => {
        const Icon = d.severity === 'error' ? CircleAlert : TriangleAlert;
        return (
          <div key={i} className="issue-row" onClick={() => onReveal(d)} title="Go to this line">
            <Icon size={14} className={`sev-${d.severity}`} />
            <span style={{ userSelect: 'text' }}>{d.message}</span>
            <span className="code">
              {d.file}:{d.line}
            </span>
          </div>
        );
      })}
      {log && <pre className="build-log">{log}</pre>}
      <div ref={end} />
    </div>
  );
}
