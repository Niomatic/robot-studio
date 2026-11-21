import { useState } from 'react';
import type { BuildStepId } from '@core/build';
import { AppsSheet } from './AppsSheet';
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

const SHEETS: Record<BuildStepId, typeof BuySheet> = { buy: BuySheet, make: MakeSheet, program: ProgramSheet, assemble: AssembleSheet, apps: AppsSheet };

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
  const folder = useBuildFolder();
  const [sheet, setSheet] = useState<BuildSheet>(lastSheet);
  const show = (s: BuildSheet, block?: string) => {
    lastSheet = s;
    setSheet(s);
    if (block) scrollToBlock(block);
  };
  const Sheet = SHEETS[sheet];
  return (
    <div className="bd-place">
      <div className="bd-layout workspace-dock-scroll">
        <BuildPanel plan={plan} status={status} sheet={sheet} onSheet={show} folder={folder} />
        <section className="float bd-sheet">
          <Sheet plan={plan} status={status[sheet]} folder={folder} show={show} />
        </section>
      </div>
      <BuildDock folder={folder} />
      <WorkshopDialog />
    </div>
  );
}
