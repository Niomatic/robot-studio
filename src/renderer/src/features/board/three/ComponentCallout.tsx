import { useEffect, useState } from 'react';
import { Box3, type Group } from 'three';
import { Code2, PanelRight } from 'lucide-react';
import { Callout, type CalloutAction } from '@/three/Callout';
import type { ComponentCallout as Content } from './calloutModel';

interface Props {
  callout: Content; bottom: boolean;
  /** How high the line rises above the component: a share of the board, so it clears the tallest part. */
  rise: number;
  /** The component's own group, measured for where its top is once its models are in. */
  body: React.RefObject<Group | null>;
  onCode?(partId: string, path: string): void; onDetails?(partId: string): void; onClose?(partId: string): void;
}

/**
 * The selected component called out on the 3D board (brief 169): the line rises from its top — down from its underside on the
 * bottom —, and its card leads to its code and its details.
 */
export function ComponentCallout({ callout, bottom, rise, body, onCode, onDetails, onClose }: Props) {
  const [top, setTop] = useState(4);
  // Its top, measured in its own frame once its models have loaded (they come in their own time); the line starts there.
  useEffect(() => {
    const measure = () => { const group = body.current; if (!group) return; group.updateWorldMatrix(true, true); const box = new Box3().setFromObject(group), local = group.worldToLocal(box.max.clone()), low = group.worldToLocal(box.min.clone()); const next = bottom ? Math.min(local.z, low.z) : Math.max(local.z, low.z); if (Number.isFinite(next)) setTop(Math.round(next * 10) / 10); };
    measure(); const late = window.setTimeout(measure, 700), later = window.setTimeout(measure, 2000);
    return () => { window.clearTimeout(late); window.clearTimeout(later); };
  }, [body, bottom, callout.id]);
  const sign = bottom ? -1 : 1;
  const actions: CalloutAction[] = [
    ...(callout.code && onCode ? [{ label: 'Code', icon: <Code2 size={12} />, title: `Open its code: ${callout.code.path}${callout.code.files > 1 ? ` (${callout.code.files} files)` : ''}`, strong: true, run: () => onCode(callout.id, callout.code!.path) }] : []),
    ...(onDetails ? [{ label: 'Details', icon: <PanelRight size={12} />, title: 'Its details on the right', run: () => onDetails(callout.id) }] : []),
  ];
  return <Callout start={top + sign * .3} end={top + sign * rise} content={callout} actions={actions} onClose={onClose ? () => onClose(callout.id) : undefined} />;
}
