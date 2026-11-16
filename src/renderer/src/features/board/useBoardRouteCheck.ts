import { useEffect, useRef, useState } from 'react';
import type { DrcFinding } from '@core/boardCircuit';
import type { Project } from '@core/types';
import { client } from '@/state/api';
import { routePayload, type BoardPathDraft } from './boardRouteDraft';

export interface RouteCheckResult { ok: boolean; problems: DrcFinding[]; stale: boolean }
type Check = { status: 'idle' | 'checking' | 'clear' | 'blocked' | 'error'; problems: DrcFinding[] };

/** One debounced engine check after cursor movement; old results cannot repaint new geometry. */
export function useBoardRouteCheck(preview: BoardPathDraft | null, project: Project | null) {
  const [check, setCheck] = useState<Check>({ status: 'idle', problems: [] });
  const generation = useRef(0);
  useEffect(() => {
    const token = ++generation.current;
    if (!preview || !preview.stretches.some((stretch) => stretch.points.length > 1)) { setCheck({ status: 'idle', problems: [] }); return; }
    setCheck({ status: 'checking', problems: [] });
    const timer = window.setTimeout(() => {
      void client.call<RouteCheckResult>('pcb.path.check', routePayload(preview)).then((result) => {
        if (token === generation.current) setCheck({ status: result.stale ? 'error' : result.ok ? 'clear' : 'blocked', problems: result.problems });
      }).catch(() => { if (token === generation.current) setCheck({ status: 'error', problems: [] }); });
    }, 250);
    return () => { window.clearTimeout(timer); generation.current++; };
  }, [preview, project]);
  return { ...check, reject(result: RouteCheckResult | null) { generation.current++; setCheck({ status: result && !result.stale ? 'blocked' : 'error', problems: result?.problems ?? [] }); } };
}
