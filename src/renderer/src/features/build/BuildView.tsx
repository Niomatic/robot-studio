import { useState } from 'react';
import type { BuildStepId } from '@core/build';
import { useApp } from '@/state/store';
import { AppsSheet } from './AppsSheet';
import { useAssemblyPlayback } from './assemble/useAssemblyPlayback';
import { AssembleSheet } from './AssembleSheet';
import { BuildDock } from './BuildDock';
import { BuildPanel } from './BuildPanel';
import { BuySheet } from './BuySheet';
import { MakeSheet } from './MakeSheet';
import { ProgramSheet } from './ProgramSheet';
import { scrollToBlock, type BuildSheet } from './SheetHead';
import { useBuildFolder, useBuildPlan } from './useBuild';
import { WorkshopDialog } from './workshop/WorkshopDialog';
import './build.css';

const SHEETS: Record<Exclude<BuildStepId, 'assemble' | 'apps'>, typeof BuySheet> = { buy: BuySheet, make: MakeSheet, program: ProgramSheet };

/** The sheet shown, kept while the person visits other places. */
let lastSheet: BuildSheet = 'buy';

/**
 * The Build place (briefs 94–98, 133, 174, 214): everything it takes to build the robot, in the order it is
 * done — buy; make the custom parts and the circuit boards; program the controllers; assemble; the apps that go
 * with it — read from the design. On the left the steps (or the build folder as files), on the right the sheet
 * of one of them.
 */
export function BuildView() {
  const { plan, status } = useBuildPlan();
  const projectId = useApp((s) => s.project!.id);
  const folder = useBuildFolder();
  const [sheet, setSheet] = useState<BuildSheet>(lastSheet);
  const [tool, setTool] = useState<{ projectId: string; id: string } | null>(null);
  const openTool = tool?.projectId === projectId ? tool.id : null;
  const selectTool = (id: string | null) => setTool(id === null ? null : { projectId, id });
  const playback = useAssemblyPlayback(projectId, plan.assembly.steps, sheet === 'assemble');
  const show = (s: BuildSheet, block?: string) => {
    if (s !== 'assemble' || (block && block !== 'assemble-steps')) playback.pause();
    if (s === 'apps' && block?.startsWith('tool-')) selectTool(block.slice('tool-'.length));
    lastSheet = s;
    setSheet(s);
    if (block) scrollToBlock(block);
  };
  const Sheet = sheet === 'assemble' || sheet === 'apps' ? null : SHEETS[sheet];
  const props = { plan, status: status[sheet], folder, show };
  return (
    <div className="bd-place">
      <div className="bd-layout workspace-dock-scroll">
        <BuildPanel plan={plan} status={status} sheet={sheet} onSheet={show} folder={folder} playback={playback} />
        <section className="float bd-sheet">
          {Sheet ? <Sheet {...props} /> : sheet === 'apps'
            ? <AppsSheet {...props} openTool={openTool} selectTool={selectTool} />
            : <AssembleSheet {...props} playback={playback} />}
        </section>
      </div>
      <BuildDock folder={folder} />
      <WorkshopDialog />
    </div>
  );
}
