import { Cable, CodeXml, Factory, FolderTree, Info, MapPin, PencilRuler, Ruler, ScrollText } from 'lucide-react';
import type { ReactNode } from 'react';
import { groupOf } from '@core/groups';
import { partKind } from '@core/schematicAppearance';
import type { ModuleDef, PartInstance } from '@core/types';
import { assemblyLabel } from '@/ui/assemblyLabel';
import { Program } from '@/features/inspector/sections/Program';
import { dispatch, useApp, useLookup, type DetailsTab } from '@/state/store';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { PartKindIcon } from '@/ui/PartKindIcon';
import { PartDesign } from '@/features/editor/PartDesign';
import { DetailsBody, DetailsHead, DetailsTabs } from './DetailsFrame';
import { partDesignTarget, partTabs, tabShown } from './detailsModel';
import { Making } from './tabs/Making';
import { PartOverview } from './tabs/PartOverview';
import { Placement } from './tabs/Placement';
import { SpecSheet } from './tabs/SpecSheet';
import { Wiring } from './tabs/Wiring';

const ICON = 14;
const TAB: Record<DetailsTab, { label: string; icon: ReactNode; title: string }> = {
  overview: { label: 'Overview', icon: <Info size={ICON} />, title: 'What it is, at a glance' },
  design: { label: 'Shape', icon: <Ruler size={ICON} />, title: 'Its shape: the dimensions it is made from' },
  // The Build place's own icon: what it takes to make this part, and making it (brief 201).
  making: { label: 'Build', icon: <Factory size={ICON} />, title: 'How it is made — material, route, files — and making it: on your machine, sliced and sent to the printer' },
  specs: { label: 'Specs', icon: <ScrollText size={ICON} />, title: 'Its data sheet' },
  wiring: { label: 'Wiring', icon: <Cable size={ICON} />, title: 'Its pins and what they are wired to' },
  program: { label: 'Program', icon: <CodeXml size={ICON} />, title: 'The program on this board' },
  placement: { label: 'Placement', icon: <MapPin size={ICON} />, title: 'Where it is and what it is mounted on' },
};
/** In the 3D places the placement tab is the part's hierarchy, each level with its Edit (brief 201): a tab of its own, not a block over every tab. */
const HIERARCHY_TAB = { label: 'Hierarchy', icon: <FolderTree size={ICON} />, title: 'Where it sits in the robot — each level with its Edit —, its place and what it is mounted on' };

/**
 * The details of one part (brief 129): its head, the tabs that say something about it, and the tab that is open. The
 * hierarchy it sits in — each level with its "Edit", which opens it in a window of its own (brief 175) — is a tab (brief 201).
 * `pinned`: the panel of the window that edits this part by itself — it stays, and a made part has its shape there.
 */
export function PartDetails({ part, def, pinned = false, schematic = false }: { part: PartInstance; def: ModuleDef; pinned?: boolean; schematic?: boolean }) {
  const project = useApp((s) => s.project)!;
  const asked = useApp((s) => s.detailsTab);
  const setDetails = useApp((s) => s.setDetails);
  const openWindow = useApp((s) => s.openWindow);
  const design = partDesignTarget(project, part);
  // An electrical part is shown as the kind of hardware it is, as in the outline (brief 193).
  const kind = partKind(project, useLookup(), part);
  const tabs = partTabs(part, def, pinned);
  const tab = tabShown(tabs, asked);
  const go = (next: DetailsTab) => setDetails(true, next);
  return (
    <>
      <DetailsHead
        icon={kind ? <PartKindIcon kind={kind} size={19} /> : <CategoryIcon category={def.category} size={19} />}
        tint={`var(--group-${groupOf(part, def)})`}
        name={part.name}
        pinned={pinned}
        action={!schematic && design && (
          <button type="button" className="btn sm primary dt-edit-part" title={`Open ${def.name} in the part editor. Saving updates every instance of this design.`} onClick={() => openWindow(design)}>
            <PencilRuler size={14} /> Edit part
          </button>
        )}
        onRename={(name) => void dispatch({ type: 'part.update', id: part.id, patch: { name } })}
        sub={
          <>
            <span className="path">{part.route ? 'Wire' : part.assemblyId ? assemblyLabel(project, part.assemblyId) : 'Robot'}</span>
            <span className="badge">{part.id}</span>
          </>
        }
      />
      {/* The robot's hierarchy is the solid design's: on a schematic sheet it is not shown (brief 182). */}
      <DetailsTabs tabs={tabs.map((id) => ({ id, ...(id === 'placement' && !schematic ? HIERARCHY_TAB : TAB[id]) }))} tab={tab} onPick={go} />
      <DetailsBody of={`${part.id}/${tab}`}>
        {tab === 'overview' && <PartOverview part={part} def={def} go={go} schematic={schematic} projectPart={!!design} />}
        {tab === 'design' && <PartDesign def={def} />}
        {tab === 'making' && <Making def={def} />}
        {tab === 'specs' && <SpecSheet def={def} partId={part.id} />}
        {tab === 'wiring' && <Wiring part={part} def={def} />}
        {tab === 'program' && <Program part={part} def={def} />}
        {tab === 'placement' && <Placement part={part} def={def} hierarchy={!schematic} pinned={pinned} />}
      </DetailsBody>
    </>
  );
}
