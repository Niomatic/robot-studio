import { useEffect, useRef, useState } from 'react';
import {
  defaultSectionPlane, defaultSectionView, type SectionPlane, type SectionReference, type SectionView,
} from '@core/view/section';
import { useApp } from '@/state/store';

const DEFAULT = defaultSectionView();
const AXES = ['x', 'y', 'z'] as const;

export function useSectionView(target?: string) {
  const shared = useApp((s) => target ? s.sectionViews[target] : undefined);
  const setShared = useApp((s) => s.setSectionView);
  const requestedLook = useApp((s) => target && s.sectionLook?.target === target ? s.sectionLook : undefined);
  const [local, setLocal] = useState(DEFAULT);
  const [draft, setDraft] = useState<SectionView | null>(null);
  const drag = useRef<SectionView | null>(null);
  const [look, setLook] = useState<{ index: number; sequence?: number }>();
  const [manipulation, setManipulation] = useState<'translate' | 'rotate'>('translate');
  const settings = draft ?? (target ? shared ?? DEFAULT : local);

  useEffect(() => {
    if (requestedLook) setLook(requestedLook);
  }, [requestedLook]);

  function publish(next: SectionView) {
    if (target) setShared(target, next);
    else setLocal(next);
  }
  function change(patch: Partial<SectionView>) {
    drag.current = null;
    setDraft(null);
    publish({ ...settings, ...patch });
  }
  function patchPlane(current: SectionView, patch: Partial<SectionPlane>) {
    return { ...current, planes: current.planes.map((plane, i) => i === current.activeIndex ? { ...plane, ...patch } : plane) };
  }
  function move(patch: Partial<SectionPlane>) {
    drag.current = patchPlane(drag.current ?? settings, patch);
    setDraft(drag.current);
  }
  function endMove() {
    if (!drag.current) return;
    publish(drag.current);
    drag.current = null;
    setDraft(null);
  }
  function add() {
    if (settings.planes.length >= AXES.length) return;
    const axis = AXES.find((axis) => !settings.planes.some((plane) => plane.axis === axis)) ?? 'x';
    change({ planes: [...settings.planes, defaultSectionPlane(axis)], activeIndex: settings.planes.length });
  }
  function remove(index: number) {
    if (settings.planes.length < 2) return;
    const planes = settings.planes.filter((_, i) => i !== index);
    const activeIndex = Math.min(planes.length - 1, settings.activeIndex - Number(index < settings.activeIndex));
    change({ planes, activeIndex });
  }

  return {
    settings, change, move, endMove, add, remove, look, manipulation, setManipulation,
    edit: (patch: Partial<SectionPlane>) => change({ planes: patchPlane(settings, patch).planes }),
    useReference: (reference: SectionReference) => change({
      planes: patchPlane(settings, { reference, offset: 0, rotation: [0, 0, 0], flipped: true }).planes,
    }),
    lookAt: () => setLook({ index: settings.activeIndex }),
    didLook: () => {
      if (look?.sequence !== undefined) useApp.getState().clearSectionLook(look.sequence);
      setLook(undefined);
    },
    toggle: () => change({ enabled: !settings.enabled }),
    reset: () => { setManipulation('translate'); change({ ...defaultSectionView(), enabled: true }); },
  };
}

export type SectionControls = ReturnType<typeof useSectionView>;
