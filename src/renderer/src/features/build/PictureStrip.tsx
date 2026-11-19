import { useMemo } from 'react';
import { controllersOf, type BuildPlan, type BuildStepId } from '@core/build';
import type { ModuleLookup, Project } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import { ScenePicture, stageIds } from './ScenePicture';
import { ToolAvatar } from './ToolAvatar';
import { MachineArt } from './workshop/MachineArt';

/**
 * What a step of the build holds, at a glance (brief 214): a few of its things as pictures in small overlapping circles in
 * the step's own header — the parts bought, the parts made and the boards, the controllers, the sub-assemblies, the apps —
 * and three dots when there are more. A circle leads to its place in the step's sheet.
 */

export type StripPicture = { kind: 'part'; moduleId: string } | { kind: 'board' } | { kind: 'stage'; stageId: string } | { kind: 'app'; extensionId: string };

export interface StripItem {
  key: string;
  title: string;
  picture: StripPicture;
  /** The block of the step's sheet it leads to. */
  block?: string;
}

/** How many pictures a strip shows before its three dots. */
export const STRIP_MAX = 7;

/** The things of a step to show, the most telling first. */
export function stripItems(step: BuildStepId, plan: BuildPlan, project: Project, lookup: ModuleLookup): StripItem[] {
  if (step === 'buy') {
    // What the robot is before what holds it together: fasteners last.
    const lines = [...plan.buy].sort((a, b) => Number(lookup(a.moduleId)?.category === 'fastener') - Number(lookup(b.moduleId)?.category === 'fastener'));
    return lines.map((l) => ({ key: l.moduleId, title: `${l.quantity} × ${l.name}`, picture: { kind: 'part', moduleId: l.moduleId }, block: `buy-${l.group}` }));
  }
  if (step === 'make') {
    const parts: StripItem[] = plan.make
      .filter((g) => g.shop !== 'pcb')
      .flatMap((g) => g.items.map((i) => ({ key: i.moduleId, title: `${i.quantity} × ${i.name}`, picture: { kind: 'part', moduleId: i.moduleId } as StripPicture, block: `make-${g.shop}-${g.material ?? ''}` })));
    const boards: StripItem[] = plan.boards
      .filter((b) => b.facts)
      .map((b) => {
        // The board's own module where it stands in the robot (brief 181): its picture, else a board drawn.
        const item = plan.make.flatMap((g) => g.items).find((i) => i.boardId === b.id);
        return { key: `board-${b.id}`, title: `${b.name} · circuit board`, picture: item ? { kind: 'part', moduleId: item.moduleId } : { kind: 'board' }, block: `make-board-${b.id}` };
      });
    return [...boards, ...parts];
  }
  if (step === 'program') {
    return controllersOf(plan).map((c) => {
      const part = project.parts.find((p) => p.id === c.partId);
      return { key: c.partId, title: `${c.partId} · ${c.board}`, picture: part ? { kind: 'part', moduleId: part.moduleId } : { kind: 'board' }, block: `program-${c.partId}` };
    });
  }
  if (step === 'assemble') {
    const stages = plan.assembly.stages.filter((s) => s.id !== 'robot');
    return (stages.length ? stages : plan.assembly.stages).map((s) => ({ key: s.id, title: s.count > 1 ? `${s.count} × ${s.title}` : s.title, picture: { kind: 'stage', stageId: s.id }, block: `stage-${s.id}` }));
  }
  return plan.apps.flatMap((g) => g.apps).map((e) => ({ key: e.id, title: e.title, picture: { kind: 'app', extensionId: e.id }, block: `tool-${e.id}` }));
}

const ORB = 22;

function Orb({ item }: { item: StripItem }) {
  const lookup = useLookup();
  const project = useApp((s) => s.project)!;
  const ids = useMemo(() => (item.picture.kind === 'stage' ? stageIds(project, item.picture.stageId) : []), [project, item.picture]);
  const pic = item.picture;
  if (pic.kind === 'part') return <PartThumb def={lookup(pic.moduleId)} size={ORB} fallback={<MachineArt kind="other" size={12} />} />;
  if (pic.kind === 'stage') return <ScenePicture ids={ids} width={ORB} height={ORB} />;
  if (pic.kind === 'app') {
    const app = project.extensions?.find((e) => e.id === pic.extensionId);
    return app ? <ToolAvatar extension={app} size={ORB} /> : null;
  }
  return <MachineArt kind="pcb" size={14} />;
}

/**
 * A row of overlapping circles, each a picture of one of the step's things; three dots for the rest. It lies inside the
 * step's header button, so a circle is a span that takes its own click before the header does.
 */
export function PictureStrip({ step, plan, onPick }: { step: BuildStepId; plan: BuildPlan; onPick(block?: string): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const items = useMemo(() => stripItems(step, plan, project, lookup), [step, plan, project, lookup]);
  if (!items.length) return null;
  const shown = items.length > STRIP_MAX ? items.slice(0, STRIP_MAX - 1) : items;
  const more = items.length - shown.length;
  return (
    <span className="bd-strip">
      {shown.map((item, i) => (
        <span
          key={item.key}
          className="bd-orb"
          style={{ zIndex: shown.length - i }}
          title={item.title}
          onClick={(e) => {
            e.stopPropagation();
            onPick(item.block);
          }}
        >
          <Orb item={item} />
        </span>
      ))}
      {more > 0 && (
        <span className="bd-orb more" title={`and ${more} more: ${items.slice(shown.length, shown.length + 4).map((i) => i.title).join(', ')}${more > 4 ? ' …' : ''}`}>
          <span>⋯</span>
        </span>
      )}
    </span>
  );
}
