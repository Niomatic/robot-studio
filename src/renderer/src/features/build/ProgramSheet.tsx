import { ArrowUpRight, Cpu } from 'lucide-react';
import { ROUTE_LABEL, STEP_FOLDER, programFolder, type ProgramRoute } from '@core/build';
import { useApp } from '@/state/store';
import { ControllerCard } from './ControllerCard';
import { BoardPicture } from './make/BoardsSection';
import { SectionHead } from './SectionFolder';
import { ExportButton, SheetHead, type SheetProps } from './SheetHead';
import { MachineArt } from './workshop/MachineArt';

const LEGEND: [ProgramRoute, string][] = [
  ['built-in', 'The whole way is open source — arduino-cli, and the uploader that comes with the board package: avrdude for AVR, esptool for ESP32, picotool for RP2040. Robot Studio runs them itself.'],
  ['copy', 'A computer that runs Linux gets files, not firmware: they are exported with a note on how to copy them onto it.'],
  ['vendor', 'A chip Robot Studio cannot write — arduino-cli has no board for it, or it needs an external programmer: its sources are exported for the tool its maker provides.'],
];

/**
 * Step 3 (brief 214): every controller of the robot programmed — by the board it sits on, made in the step before, and
 * the bought boards that sit on none. Each with how its program gets onto it and the guided way there.
 */
export function ProgramSheet({ plan, status, folder, show }: SheetProps) {
  const openWindow = useApp((s) => s.openWindow);
  const boards = plan.boards.filter((b) => b.controllers.length);
  const any = boards.length > 0 || plan.controllers.length > 0;
  return (
    <>
      <SheetHead step="program" icon={Cpu} title="Program the controllers" lead="Every controller of the robot gets its program: how it gets onto it, the guided way there, and its files." status={status}>
        {any && <ExportButton folder={folder} steps={['program']} label="Export the programs" />}
      </SheetHead>
      <div className="bd-body workspace-dock-scroll">
        {!any && <p className="bd-none">The robot has no controller yet. A board that runs a program — an ESP32, an Arduino, a Raspberry Pi — appears here when it is added.</p>}
        {boards.map((board) => (
          <section key={board.id} className="bd-shop" id={`bd-program-board-${board.id}`}>
            <SectionHead
              folder={<MachineArt kind="pcb" />}
              title={`On ${board.name}`}
              line={board.facts ? 'Made in step 2: check it as its Test says before it is programmed the first time' : 'Nothing is placed on this board yet'}
              count={board.controllers.length}
              unit={board.controllers.length === 1 ? 'controller' : 'controllers'}
            >
              {board.facts && (
                <button className="btn sm ghost bd-sect-link" title="Its files, what goes where, and the check before it is powered" onClick={() => openWindow({ board: board.id })}>
                  <BoardPicture plan={plan} board={board} size={22} />
                  The board
                  <ArrowUpRight size={12} />
                </button>
              )}
            </SectionHead>
            {board.controllers.map((item) => (
              <ControllerCard key={item.partId} item={item} folder={`${STEP_FOLDER.program}/${programFolder(item)}`} show={show} />
            ))}
          </section>
        ))}
        {plan.controllers.length > 0 && (
          <section className="bd-shop" id="bd-program-bought">
            <SectionHead folder={<Cpu />} title="Bought boards" line="Controllers that sit on none of the robot's own boards: they are bought ready, and only programmed." count={plan.controllers.length} unit={plan.controllers.length === 1 ? 'board' : 'boards'} />
            {plan.controllers.map((item) => (
              <ControllerCard key={item.partId} item={item} folder={`${STEP_FOLDER.program}/${programFolder(item)}`} show={show} />
            ))}
          </section>
        )}
        {any && (
          <div className="bd-legend">
            {LEGEND.map(([route, text]) => (
              <div key={route} className="bd-legend-item">
                <span className={`bd-route ${route}`}>{ROUTE_LABEL[route]}</span>
                <p>{text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
