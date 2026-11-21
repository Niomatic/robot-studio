import { ArrowUpRight, CircuitBoard, Cpu } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { STEP_FOLDER, programFolder, type ProgramItem } from '@core/build';
import { useApp } from '@/state/store';
import { ControllerCard } from './ControllerCard';
import { BoardPicture } from './make/BoardsSection';
import { ExportButton, SheetHead, type SheetProps } from './SheetHead';
import './program/program.css';

export function ProgramSheet({ plan, status, folder, show }: SheetProps) {
  const openWindow = useApp((s) => s.openWindow);
  const disclosureGroup = useId();
  const boards = plan.boards.filter((board) => board.controllers.length);
  const all = [...boards.flatMap((board) => board.controllers), ...plan.controllers];
  const first = all.find((controller) => controller.route === 'built-in' && controller.files.length) ?? all[0];
  const sheetStatus = status.state === 'todo' || !all.some((controller) => controller.route === 'built-in')
    ? { ...status, verdict: status.summary } : status;
  const rows = (items: ProgramItem[]) => items.map((item) => (
    <ControllerCard key={item.partId} item={item} exportPath={`${STEP_FOLDER.program}/${programFolder(item)}`}
      group={disclosureGroup} initiallyOpen={item === first} show={show} />
  ));

  return (
    <>
      <SheetHead step="program" icon={Cpu} title="Program the controllers" lead="Set up, build and load programs for your robot." status={sheetStatus}>
        {all.length > 0 && <ExportButton folder={folder} steps={['program']} label="Export programs" />}
      </SheetHead>
      <div className="bd-body bp-program-body workspace-dock-scroll">
        <div className="bp-groups">
          {!all.length && <p className="bd-none">Add a controller to your robot to build or export its program here.</p>}
          {boards.map((board) => (
            <ControllerGroup key={board.id} id={`bd-program-board-${board.id}`} title={board.name}
              avatar={<BoardPicture plan={plan} board={board} size={38} />} count={board.controllers.length}
              action={board.facts && (
                <button className="btn sm ghost" title="Open fabrication and bring-up checks" onClick={() => openWindow({ board: board.id })}>
                  Board details <ArrowUpRight size={13} />
                </button>
              )}>
              {rows(board.controllers)}
            </ControllerGroup>
          ))}
          {plan.controllers.length > 0 && (
            <ControllerGroup id="bd-program-bought" title="Bought boards" avatar={<span className="bp-group-icon"><CircuitBoard size={19} /></span>} count={plan.controllers.length}>
              {rows(plan.controllers)}
            </ControllerGroup>
          )}
        </div>
      </div>
    </>
  );
}

function ControllerGroup({ id, title, avatar, count, action, children }: {
  id: string; title: string; avatar: ReactNode; count: number; action?: ReactNode; children: ReactNode;
}) {
  return (
    <section className="bp-group" id={id} aria-labelledby={`${id}-title`}>
      <header className="bp-group-head">
        {avatar}
        <div className="bp-group-label">
          <h2 id={`${id}-title`}>{title}</h2>
          <p>{count} {count === 1 ? 'controller' : 'controllers'}</p>
        </div>
        {action}
      </header>
      <div className="bp-controller-list">{children}</div>
    </section>
  );
}
