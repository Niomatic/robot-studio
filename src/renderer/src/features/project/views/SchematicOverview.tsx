import { CircuitBoard, FileStack } from 'lucide-react';
import { boardLayout, interBoardNets, partsForBoard, projectBoards } from '@core/boards';
import { DEFAULT_PCB_STACKUP } from '@core/pcbConfiguration';
import { boardSheets, partsForSchematicSheet } from '@core/schematicSheets';
import type { Pcb } from '@core/types';
import { useApp } from '@/state/store';
import { Block, Page, Stats, plural, type OverviewProps } from './blocks';

/** What each file of the electrical side keeps, in a sentence. */
const LEAD: Record<string, string> = {
  'electrical/schematic/sheet.json': 'Where every symbol sits: the board each electrical part is on, the drawing page it is drawn on and its place there.',
  'electrical/boards.json': 'The circuit boards of the robot. Each is its own board with its own copper; its drawing may run over several pages.',
  'electrical/schematic/appearance.json': 'How the boards, parts and groups look in the schematic: the pictures and colours chosen for them. It changes nothing electrical.',
  'electrical/schematic/overview.json': 'Where each board and group stands on the System Overview, as it was arranged by dragging. It changes nothing electrical.',
};

const layers = (pcb: Pcb): number => pcb.stackup?.copperLayers ?? DEFAULT_PCB_STACKUP.copperLayers;

/** The electrical side's own files: the boards of the robot and the drawing pages of each — a click opens one in Schematic. */
export function SchematicOverview({ file }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  const setSchematicView = useApp((s) => s.setSchematicView);
  const boards = projectBoards(project);
  const sheets = boards.reduce((n, b) => n + boardSheets(project, b.id).length, 0);
  const offBoard = partsForBoard(project, null).length;
  const open = (boardId: string, sheetId?: string) => {
    setSchematicView(sheetId ? { section: 'boards', boardId, sheetId, list: null } : { section: 'boards', boardId, list: 'board' });
    setWorkspace('schematic');
  };

  return (
    <Page lead={LEAD[file.path] ?? 'Part of the electrical side of the robot.'}>
      <Stats
        items={[
          { value: boards.length, label: boards.length === 1 ? 'board' : 'boards' },
          { value: sheets, label: 'drawing pages' },
          { value: interBoardNets(project).length, label: 'nets between boards' },
          { value: offBoard, label: 'devices off the boards', title: 'Actuators, batteries and modules joined by cable' },
        ]}
      />
      <Block title="Boards" aside="a click opens it in Schematic" flat>
        <div className="pv-cards">
          {boards.map((board) => {
            const pcb = boardLayout(project, board.id);
            const copper = layers(pcb);
            return (
              <article key={board.id} className="pv-asm" role="button" tabIndex={0} onClick={() => open(board.id)} onKeyDown={(e) => e.key === 'Enter' && open(board.id)}>
                <header>
                  <CircuitBoard size={15} />
                  <b>{board.name}</b>
                  <span className="pv-dim mono">{board.id}</span>
                </header>
                {board.description && <p>{board.description}</p>}
                <div className="pv-sub">
                  {plural(partsForBoard(project, board.id).length, 'part')} on it · {pcb.width} × {pcb.height} mm · {copper} layers
                </div>
                <div className="pv-tags">
                  {boardSheets(project, board.id).map((sheet) => (
                    <button
                      key={sheet.id}
                      className="pv-tag link"
                      title={sheet.description ?? `Open ${sheet.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        open(board.id, sheet.id);
                      }}
                    >
                      <FileStack size={11} /> {sheet.name} <em>{partsForSchematicSheet(project, board.id, sheet.id).length}</em>
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </Block>
    </Page>
  );
}
