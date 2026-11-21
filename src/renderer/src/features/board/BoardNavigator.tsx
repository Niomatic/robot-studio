import { CircuitBoard, Layers, MoreHorizontal, Plus } from 'lucide-react';
import { useState } from 'react';
import { boardLayout, projectBoards } from '@core/boards';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { pcbUnits, formatPcbLength, formatPcbValue } from '@core/pcbUnits';
import type { PcbLayerKey, PcbViewSettings } from '@core/pcbView';
import type { ModuleLookup, Project } from '@core/types';
import { BoardLayers } from './BoardLayers';
import { pcbPads } from '@core/pcb';
import { drillHoles } from './holes/drillModel';
import { BoardNets } from './BoardNets';
import { PartsTray } from './PartsTray';
import './pcbNavigator.css';

interface Props {
  project: Project; local: Project; boardId: string; lookup: ModuleLookup; view: PcbViewSettings; selection: string[];
  pickBoard(id: string): void; changeView(patch: Partial<PcbViewSettings>): void;
  pickPart(id: string | null): void; placePart(id: string): void; create(): void; rename(id: string): void; setup(): void; schematic(): void;
  focusedNetId?: string | null; pickNet?(id: string | null): void; focusNet?(id: string): void; focusPart?(id: string): void;
  /** Make a layer the current one, and with `open` show its Properties (briefs 162, 163). */
  selectLayer(layer: PcbLayerKey, open?: boolean, keep?: boolean): void;
  /** No layer picked out (brief 169). */
  allLayers(): void;
  /** A layer's right-click menu. */
  layerMenu(layer: PcbLayerKey, x: number, y: number): void;
}
const tabs = ['nets', 'components', 'layers'] as const;
export function BoardNavigator({ project, local, boardId, lookup, view, selection, pickBoard, changeView, pickPart, placePart, create, rename, setup, schematic, focusedNetId, pickNet, focusNet, focusPart, selectLayer, allLayers, layerMenu }: Props) {
  const [tab, setTab] = useState<typeof tabs[number]>('nets');
  const stack = pcbConfiguration(local.pcb).stackup.stack;
  return <aside className="pcb-navigator" aria-label="PCB navigator"><div className="pcb-nav-scroll workspace-dock-scroll"><div className="pcb-nav-heading"><span>Project boards</span><button className="icon-btn" title="Create control board" aria-label="Create control board" onClick={create}><Plus size={13} /></button></div><div className="pcb-boards">{projectBoards(project).map((board) => {
    const pcb = boardLayout(project, board.id);
    const units = pcbUnits(pcb);
    return <div className="pcb-board-entry" key={board.id}><button className={'pcb-board-link ' + (boardId === board.id ? 'active' : '')} aria-current={boardId === board.id ? 'page' : undefined} onClick={() => pickBoard(board.id)}><CircuitBoard size={16} /><span><b>{board.name}</b><small>{board.id} · {formatPcbValue(pcb.width, units)} × {formatPcbLength(pcb.height, units)}</small></span></button><button className="icon-btn" title={'Rename ' + board.name} aria-label={'Rename ' + board.name} onClick={() => rename(board.id)}><MoreHorizontal size={13} /></button></div>;
  })}</div><div className="pcb-panel-caption"><CircuitBoard size={13} /><b>PCB</b><span>{boardId}</span></div>
    <div className="pcb-nav-tabs" role="tablist" aria-label="PCB navigation" onKeyDown={(event) => {
      const index = tabs.indexOf(tab);
      const next = event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] : event.key === 'ArrowLeft' ? tabs[(index + tabs.length - 1) % tabs.length] : event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : null;
      if (!next) return;
      event.preventDefault(); setTab(next); event.currentTarget.querySelector<HTMLButtonElement>('#pcb-nav-tab-' + next)?.focus();
    }}>{tabs.map((item) => <button key={item} id={'pcb-nav-tab-' + item} role="tab" aria-controls={'pcb-nav-panel-' + item} aria-selected={tab === item} tabIndex={tab === item ? 0 : -1} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item === 'nets' ? 'Nets' : item === 'components' ? 'Components' : 'Layers'}</button>)}</div>
    <div id={'pcb-nav-panel-' + tab} role="tabpanel" aria-labelledby={'pcb-nav-tab-' + tab}>
      {tab === 'nets' ? <BoardNets project={local} lookup={lookup} focusedNetId={focusedNetId === undefined ? view.focusedNetId : focusedNetId} pickNet={pickNet ?? ((id) => changeView({ focusedNetId: id }))} pickPart={pickPart} focusNet={focusNet} focusPart={focusPart} /> : tab === 'layers' ? <BoardLayers stack={stack} pcb={local.pcb} view={view} change={changeView} select={selectLayer} all={allLayers} menu={layerMenu} drills={drillHoles(local, lookup, pcbPads(local, lookup), pcbConfiguration(local.pcb).holes).length} /> : <PartsTray parts={local.parts} pcb={local.pcb} lookup={lookup} selection={selection} onPick={pickPart} onPlace={placePart} onSchematic={schematic} onFocus={focusPart} />}
    </div>
    <div className="pcb-nav-footer"><button className="btn sm" onClick={setup}><Layers size={14} />Stackup & board setup</button></div>
  </div></aside>;
}
