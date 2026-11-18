import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { boardById, boardLayout } from '@core/boards';
import type { Command } from '@core/commands';
import type { PcbViewSettings } from '@core/pcbView';
import { normalizePcbKeepout, normalizePcbZone, type PcbPolygon, type PcbZoneFill } from '@core/pcbZones';
import type { Project, Vec2 } from '@core/types';
import { dispatch, request, useApp } from '@/state/store';
import { newBoardRegion, polygonRings, regionById, withRing, type BoardRegion, type BoardRegionDraft } from './boardZoneDraft';

/** Region drafts are private; shared commands retain the original record for compare-and-swap. */
export function useBoardZones(project: Project, boardId: string, view: PcbViewSettings, changeView: (patch: Partial<PcbViewSettings>) => void) {
  const [draft, setDraft] = useState<BoardRegionDraft | null>(null), [saving, setSaving] = useState(false), [filling, setFilling] = useState(false), [error, setError] = useState('');
  const dragging = useRef<{ ring: number; index: number; pointer: number } | null>(null), mounted = useRef(true), savingRef = useRef(false);
  // A region added from the right-click starts at the point that was clicked (brief 159).
  const first = useRef<Vec2 | null>(null);
  const selected = regionById(project, view.selectedRegion);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!view.zoneTool) { setDraft((current) => current?.expected === null ? null : current); return; }
    try {
      if (view.mode !== '2d') changeView({ mode: '2d' });
      const region = newBoardRegion(project, view, view.zoneTool), corner = first.current; first.current = null;
      if (corner) region.value.polygon = { ...region.value.polygon, outer: [corner] };
      setDraft((current) => current?.expected === null && current.region.kind === region.kind && !corner ? current : { region, expected: null, mode: 'draw', ring: 0 }); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); changeView({ zoneTool: null }); }
  }, [view.zoneTool]);
  useEffect(() => {
    if (savingRef.current || !draft?.expected) return;
    const latest = regionById(project, { kind: draft.region.kind, id: draft.region.value.id });
    if (JSON.stringify(latest?.value) === JSON.stringify(draft.expected)) return;
    setDraft(null); setError('This region changed in another window or through an agent. Its latest version is selected.'); dragging.current = null;
  }, [project, draft?.expected, saving]);
  const validScope = () => {
    const state = useApp.getState();
    try { return state.project?.id === project.id && boardById(state.project, state.boardId ?? undefined).id === boardId; } catch { return false; }
  };
  const cancel = () => { setDraft(null); dragging.current = null; setError(''); if (view.zoneTool) changeView({ zoneTool: null }); };
  const beginEdit = (mode: 'properties' | 'vertices' | 'hole' = 'properties'): BoardRegionDraft | null => {
    const base = draft ?? (selected ? { region: structuredClone(selected), expected: structuredClone(selected.value), mode: 'properties' as const, ring: null } : null);
    if (!base || base.region.value.locked || saving) return null;
    if (mode === 'hole') {
      const polygon = base.region.value.polygon;
      return { ...base, mode, ring: polygon.holes.length + 1, region: { ...base.region, value: { ...base.region.value, polygon: { ...polygon, holes: [...polygon.holes, []] } } } as BoardRegion };
    }
    return { ...base, mode: mode === 'properties' ? base.mode : mode, ring: mode === 'vertices' ? null : base.ring };
  };
  const edit = (region: BoardRegion) => { const base = beginEdit(); if (base) { setDraft({ ...base, region }); setError(''); } };
  const polygon = (next: PcbPolygon) => { const base = beginEdit(); if (base) setDraft({ ...base, region: { ...base.region, value: { ...base.region.value, polygon: next } } as BoardRegion }); };
  const inside = ([x, y]: Vec2) => x >= 0 && y >= 0 && x <= project.pcb.width && y <= project.pcb.height;
  const movePoint = (ringIndex: number, index: number, at: Vec2) => {
    if (!draft || saving || !inside(at)) return;
    const current = draft.region.value.polygon, ring = polygonRings(current)[ringIndex];
    polygon(withRing(current, ringIndex, ring.map((point, i) => i === index ? at : point)));
  };
  const corner = (at: Vec2) => {
    if (!draft || draft.ring === null || saving) return;
    if (!inside(at)) return setError('Place region corners inside the board outline.');
    const current = draft.region.value.polygon, ring = polygonRings(current)[draft.ring], last = ring.at(-1);
    if (last?.[0] === at[0] && last[1] === at[1]) return;
    if (ring.length >= 8192) return setError('This boundary has reached its 8192-corner limit.');
    polygon(withRing(current, draft.ring, [...ring, at])); setError('');
  };
  const back = () => { if (draft?.ring !== null && draft?.ring !== undefined) { const current = draft.region.value.polygon, ring = polygonRings(current)[draft.ring]; polygon(withRing(current, draft.ring, ring.slice(0, -1))); } };
  const run = async (command: Command) => {
    if (savingRef.current || !validScope()) return false;
    savingRef.current = true; setSaving(true);
    try { return !!await dispatch(command); }
    finally { savingRef.current = false; if (mounted.current) setSaving(false); }
  };
  const finish = async () => {
    if (!draft || savingRef.current) return;
    try {
      const region = draft.region;
      const command: Command = region.kind === 'zone'
        ? { type: 'pcb.zone.set', projectId: project.id, boardId, zone: normalizePcbZone(region.value, project.pcb), expected: draft.expected as typeof region.value | null }
        : { type: 'pcb.keepout.set', projectId: project.id, boardId, keepout: normalizePcbKeepout(region.value, project.pcb), expected: draft.expected as typeof region.value | null };
      if (await run(command) && mounted.current && validScope()) { setDraft(null); setError(''); changeView({ zoneTool: null, selectedRegion: { kind: region.kind, id: region.value.id }, zonesPanel: true, ...(region.kind === 'zone' ? { activeLayer: region.value.layer, hiddenLayers: view.hiddenLayers.filter((layer) => layer !== region.value.layer), showCopper: true } : {}) }); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const remove = async () => {
    if (!selected || draft || selected.value.locked) return;
    const command: Command = selected.kind === 'zone' ? { type: 'pcb.zone.remove', id: selected.value.id, expected: selected.value, projectId: project.id, boardId } : { type: 'pcb.keepout.remove', id: selected.value.id, expected: selected.value, projectId: project.id, boardId };
    if (await run(command) && mounted.current && validScope()) changeView({ selectedRegion: null });
  };
  const toggleLock = async () => {
    if (!selected || draft) return;
    await run(selected.kind === 'zone' ? { type: 'pcb.zone.lock', id: selected.value.id, locked: !selected.value.locked, expected: selected.value, projectId: project.id, boardId } : { type: 'pcb.keepout.lock', id: selected.value.id, locked: !selected.value.locked, expected: selected.value, projectId: project.id, boardId });
  };
  const fill = async () => {
    // The board as stored now: a teardrop setting dispatched a moment ago asks for this fill.
    const latest = useApp.getState().project, pcb = latest ? boardLayout(latest, boardId) : project.pcb;
    if (filling || saving || draft || !(pcb.zones?.length || pcb.teardrops) || !validScope()) return;
    setFilling(true); setError('');
    const result = await request<{ stale: boolean; fill?: PcbZoneFill }>('pcb.zones.fill', { projectId: project.id, boardId });
    if (mounted.current) { setFilling(false); if (result?.stale) setError('The board changed while the regions were being rebuilt. Rebuild them again.'); }
  };
  return { selected, draft, saving, filling, error, edit, polygon, corner, back, finish, cancel, remove, fill, toggleLock, movePoint,
    /** The first corner of the region about to be drawn: where the right-click was. */
    firstCorner: (at: Vec2) => { first.current = at; },
    editBoundary: () => { const next = beginEdit('vertices'); if (next) { changeView({ mode: '2d' }); setDraft(next); } },
    addCutout: () => { const next = beginEdit('hole'); if (next) { changeView({ mode: '2d' }); setDraft(next); } },
    beginVertex: (event: PointerEvent, ring: number, index: number) => { if (!draft || saving || event.button !== 0) return; event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); dragging.current = { ring, index, pointer: event.pointerId }; },
    moveVertex: (event: PointerEvent, at: Vec2): boolean => { const vertex = dragging.current; if (!draft || !vertex || vertex.pointer !== event.pointerId) return false; movePoint(vertex.ring, vertex.index, at); return true; },
    endVertex: () => { const active = !!dragging.current; dragging.current = null; return active; },
  };
}
export type BoardZonesController = ReturnType<typeof useBoardZones>;
