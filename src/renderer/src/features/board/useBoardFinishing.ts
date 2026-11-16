import { useEffect, useRef, useState } from 'react';
import { boardById } from '@core/boards';
import { normalizePcbStitching, stitchingLayers, type PcbStitching } from '@core/pcbStitching';
import type { PcbTeardrops } from '@core/pcbTeardrops';
import type { Project } from '@core/types';
import { dispatch, request, useApp } from '@/state/store';

/** What the Zones panel shows below the regions: teardrops, or one via stitching (null id = a new one). */
export type FinishSelection = { kind: 'teardrops' } | { kind: 'stitching'; id: string | null };

/** Teardrops and stitching: commands for settings, KiCad's native job for vias and copper. Failures are toasts. */
export function useBoardFinishing(project: Project, boardId: string, refill: () => Promise<void>) {
  const [busy, setBusy] = useState<'teardrops' | 'stitching' | null>(null), [note, setNote] = useState('');
  const mounted = useRef(true), running = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const current = () => {
    const state = useApp.getState();
    try { return state.project?.id === project.id && boardById(state.project, state.boardId ?? undefined).id === boardId; } catch { return false; }
  };
  const run = async (kind: 'teardrops' | 'stitching', work: () => Promise<void>) => {
    if (running.current || !current()) return;
    running.current = true; setBusy(kind); setNote('');
    try { await work(); } finally { running.current = false; if (mounted.current) setBusy(null); }
  };
  /** A teardrop change only takes effect in KiCad's fill: refill at once. */
  const teardrops = (value: Partial<PcbTeardrops> | null) => run('teardrops', async () => {
    if (await dispatch({ type: 'pcb.teardrops.set', projectId: project.id, boardId, teardrops: value })) await refill();
  });
  const stitch = (value: PcbStitching) => run('stitching', async () => {
    const result = await request<{ stale: boolean; stitched?: { vias: number; rejected: number } }>('pcb.zones.stitch', { projectId: project.id, boardId, stitching: value });
    if (!result || !mounted.current) return;
    if (result.stale) setNote('The board changed while KiCad was stitching it; nothing was stored. Stitch it again.');
    else if (result.stitched) setNote(`KiCad kept ${result.stitched.vias} via${result.stitched.vias === 1 ? '' : 's'}${result.stitched.rejected ? ` and removed ${result.stitched.rejected} its DRC rejected` : ''}.`);
  });
  const removeStitching = (id: string) => run('stitching', async () => {
    if (await dispatch({ type: 'pcb.stitching.remove', projectId: project.id, boardId, id })) await refill();
  });
  return { busy, note, teardrops, stitch, removeStitching };
}
export type BoardFinishingController = ReturnType<typeof useBoardFinishing>;

/** The nets a stitching can tie: those with pours on two or more layers, ground first. */
export function stitchableNets(project: Project) {
  return project.nets.filter((net) => stitchingLayers(project.pcb, net.id).length >= 2)
    .sort((a, b) => Number(/gnd|ground/i.test(b.name)) - Number(/gnd|ground/i.test(a.name)) || a.name.localeCompare(b.name));
}

/** A new stitching for a net, with an ID nobody uses and the board's via rule. */
export function newStitching(project: Project, netId: string): PcbStitching {
  const net = project.nets.find((item) => item.id === netId)!, base = 'S' + net.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
  let id = base, n = 2;
  while (project.pcb.stitching?.some((item) => item.id === id)) id = `${base}${n++}`;
  return normalizePcbStitching({ id, name: `${net.name} stitching`, netId }, project.pcb);
}
