import { useEffect, useState } from 'react';
import type { NativeRouterStatus } from '@core/pcbNativeRouting';
import type { Vec2 } from '@core/types';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { useManualBoardRouting } from './useManualBoardRouting';
import { useNativeBoardRouting } from './useNativeBoardRouting';
import { NOTHING_CHANGED } from '@/ui/stable';
export type { BoardPathDraft } from './boardRouteDraft';

/** A verified native runtime is preferred; missing installations retain explicitly manual routing. */
export function useBoardRouting(boardId: string, cursor: Vec2 | null, active = false) {
  const connected = useApp((state) => state.connected);
  const [status, setStatus] = useState<NativeRouterStatus>({ available: false });
  const manual = useManualBoardRouting(boardId, cursor), native = useNativeBoardRouting(boardId, cursor);
  useEffect(() => {
    let current = true;
    if (connected) void client.call<NativeRouterStatus>('pcb.native.status').then((value) => { if (current) setStatus(value); }).catch(() => { if (current) setStatus({ available: false }); });
    else { setStatus({ available: false }); native.cancel(); }
    return () => { current = false; };
  }, [connected, active]);
  const useNative = !!native.draft || status.available && !manual.draft;
  return { ...(useNative ? native : { ...manual, live: null, measurements: undefined, changedCopper: NOTHING_CHANGED as Set<string> }), engine: useNative ? 'native' as const : 'manual' as const, nativeStatus: status };
}
