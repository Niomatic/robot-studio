import { useMemo, useState } from 'react';
import { extensionsStatus, type BuildStepId } from '@core/build';
import type { Extension } from '@core/types';
import { useApp } from '@/state/store';
import { BoardStep } from './BoardStep';
import { BuildPanel } from './BuildPanel';
import { BuySheet } from './BuySheet';
import { MakeSheet } from './MakeSheet';
import { ProgramSheet } from './ProgramSheet';
import { scrollToBlock, type BuildSheet } from './SheetHead';
import { ToolsSheet } from './ToolsSheet';
import { useBuildFolder, useBuildPlan } from './useBuild';
import './build.css';

const SHEETS = { make: MakeSheet, board: BoardStep, buy: BuySheet, program: ProgramSheet };
const NONE: Extension[] = [];

/** The sheet shown, kept while the person visits other places. */
let lastSheet: BuildSheet = 'make';

/**
 * The Build place (briefs 94–98, 133): everything it takes to build the robot, in the order it
 * is done — make, order the board, buy, program — read from the design, and beside those the
 * apps and tools made for this robot. On the left the steps (or the build folder as files), on
 * the right the sheet of one of them.
 */
export function BuildView() {
  const { plan, status } = useBuildPlan();
  const folder = useBuildFolder();
  const extensions = useApp((s) => s.project!.extensions) ?? NONE;
  const tools = useMemo(() => extensionsStatus(extensions), [extensions]);
  const [sheet, setSheet] = useState<BuildSheet>(lastSheet);
  const show = (s: BuildSheet, block?: string) => {
    lastSheet = s;
    setSheet(s);
    if (block) scrollToBlock(block);
  };
  const Sheet = sheet === 'tools' ? null : SHEETS[sheet];
  return (
    <div className="bd-place">
      <BuildPanel plan={plan} status={status} tools={tools} extensions={extensions} sheet={sheet} onSheet={show} folder={folder} />
      <section className="float bd-sheet">{sheet === 'tools' || !Sheet ? <ToolsSheet status={tools} /> : <Sheet plan={plan} status={status[sheet as BuildStepId]} folder={folder} show={show} />}</section>
    </div>
  );
}
