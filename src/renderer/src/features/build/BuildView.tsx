import { useState } from 'react';
import type { BuildStepId } from '@core/build';
import { BoardStep } from './BoardStep';
import { BuildPanel } from './BuildPanel';
import { BuySheet } from './BuySheet';
import { MakeSheet } from './MakeSheet';
import { ProgramSheet } from './ProgramSheet';
import { useBuildFolder, useBuildPlan } from './useBuild';
import './build.css';

const SHEETS = { make: MakeSheet, board: BoardStep, buy: BuySheet, program: ProgramSheet };

/** The step shown, kept while the person visits other places. */
let lastStep: BuildStepId = 'make';

/**
 * The Build place (briefs 94–98): everything it takes to build the robot, in the order it
 * is done — make, order the board, buy, program — read from the design. On the left the
 * steps (or the build folder as files), on the right the sheet of one step.
 */
export function BuildView() {
  const { plan, status } = useBuildPlan();
  const folder = useBuildFolder();
  const [step, setStep] = useState<BuildStepId>(lastStep);
  const show = (s: BuildStepId) => {
    lastStep = s;
    setStep(s);
  };
  const Sheet = SHEETS[step];
  return (
    <div className="bd-place">
      <BuildPanel plan={plan} status={status} step={step} onStep={show} folder={folder} />
      <section className="float bd-sheet">
        <Sheet plan={plan} status={status[step]} folder={folder} />
      </section>
    </div>
  );
}
