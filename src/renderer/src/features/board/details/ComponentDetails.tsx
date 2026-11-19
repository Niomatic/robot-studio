import { useState } from 'react';
import { ArrowUpRight, Cable, CircleAlert, Footprints, Lock, Scan, Trash2, Unlock, Workflow } from 'lucide-react';
import { boardById, projectForBoard } from '@core/boards';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import { padPosition, type PcbPad, type RatsLine } from '@core/pcb';
import { resolvedFootprint } from '@core/pcbFootprint';
import { padOverrideWords } from '@core/pcbPadOverrides';
import { formatPcbLength, pcbUnits } from '@core/pcbUnits';
import type { ModuleDef, ModuleLookup, PartInstance, Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { netColor } from '@/ui/netColor';
import { Block, Fact, Meter, Stat } from '@/features/details/blocks';
import { placementEditConflict } from '../boardEditSource';
import { BoardFootprintDetails } from '../BoardFootprintDetails';
import type { PcbDetailsTab } from './boardDetailsModel';
import { FootprintArt, PlacementArt } from './pcbArt';
import { PadMaskPaste, padOwn } from './PadMaskPaste';
import { PlacementFields } from './PlacementFields';

interface Props {
  project: Project; boardId: string; lookup: ModuleLookup; part: PartInstance; def: ModuleDef; tab: PcbDetailsTab; pads: PcbPad[]; rats: RatsLine[];
  go(tab: PcbDetailsTab): void; focus?(): void; schematic(): void; robot(): void; remove(): void; highlightNet(netId: string): void;
}

/** A component on the board (brief 153): how it lies, where, what each pad is wired to, and the footprint it is made of. */
export function ComponentDetails({ project, boardId, lookup, part, def, tab, pads, rats, go, focus, schematic, robot, remove, highlightNet }: Props) {
  const local = projectForBoard(project, boardId), placement = local.pcb.placements[part.id], units = pcbUnits(local.pcb);
  const footprint = resolvedFootprint(def), mine = pads.filter((pad) => pad.partId === part.id);
  const open = new Set(rats.flatMap((rat) => [rat.fromPad, rat.toPad]).filter((key) => key.startsWith(part.id + '.')));
  const wired = mine.filter((pad) => pad.netId).length;
  const [padPick, setPadPick] = useState<string | null>(null);
  const bare = new Set(footprint.pads.filter((pad) => pad.paste === false).map((pad) => pad.number));
  if (!placement) return <Block title="Not placed"><p className="dt-lead">{part.id} is assigned to this board and waits to be placed. Choose Place in Components.</p></Block>;
  const outline = footprint.courtyard.map((point) => padPosition(placement, point));
  if (tab === 'placement') {
    const parts = Object.entries(local.pcb.placements).flatMap(([id, at]) => { const other = local.parts.find((item) => item.id === id), otherDef = other && lookup(other.moduleId); return otherDef ? [{ id, outline: resolvedFootprint(otherDef).courtyard.map((point) => padPosition(at, point)) }] : []; });
    return <>
      <PlacementArt width={local.pcb.width} height={local.pcb.height} parts={parts} part={part.id} centre={[placement.x, placement.y]} rotation={placement.rotation} side={placement.side} units={units} />
      <PlacementFields key={JSON.stringify(placement)} project={project} boardId={boardId} partId={part.id} initial={placement} />
    </>;
  }
  if (tab === 'pads') return <>
    <Block title="Pads" right={`${wired} of ${mine.length} wired${open.size ? ` · ${open.size} open` : ''}`}>
      <div className="dt-pinstrip">{mine.map((pad) => <i key={pad.key} className={(pad.net ? 'on' : '') + (open.has(pad.key) ? ' open' : '')} style={pad.net ? { background: netColor(pad.net) } : undefined} title={`Pad ${pad.number} · ${pad.pinId} — ${pad.net ?? 'not wired'}${open.has(pad.key) ? ' · not connected yet' : ''}`} />)}</div>
    </Block>
    <PadMaskPaste project={project} boardId={boardId} partId={part.id} pads={mine} bare={bare} pick={mine.some((pad) => pad.number === padPick) ? padPick : null} setPick={setPadPick} units={units} />
    <div className="pcbd-pads" role="list">{mine.map((pad) => <div key={pad.key} className={'pcbd-pad' + (padPick === pad.number ? ' picked' : '')} role="listitem">
      <button className="no" title={`Pad ${pad.number}: its own mask and paste`} onClick={() => setPadPick(padPick === pad.number ? null : pad.number)}>{pad.number}</button><span className="pin">{pad.pinId}{Object.keys(padOwn(pad, bare)).length > 0 && <em className="pcbd-own" title="This pad has its own mask or paste">{padOverrideWords(padOwn(pad, bare))}</em>}</span>
      {pad.net ? <button className="pcbd-net" title={`Highlight ${pad.net} on the board`} onClick={() => highlightNet(pad.netId!)}><i style={{ background: netColor(pad.net) }} />{pad.net}</button> : <span className="pcbd-free">not wired</span>}
      {open.has(pad.key) && <span className="pcbd-open" title="Not connected by copper yet">open</span>}
    </div>)}</div>
  </>;
  if (tab === 'footprint') return <div className="pcbd-footprint"><BoardFootprintDetails def={def} units={units} /></div>;
  // Its own schematic page (brief 173): the page it is drawn on, of the board it is on.
  const sheetOf = schematicSheetOfPart(project, part.id), sheet = sheetOf && boardSheets(project, sheetOf.boardId).find((item) => item.id === sheetOf.sheetId);
  const page = sheetOf && sheet ? { name: sheet.name, board: boardById(project, sheetOf.boardId).name } : null;
  const lock = async () => {
    const problem = placementEditConflict(useApp.getState().project, { projectId: project.id, boardId }, part.id, placement);
    if (problem) return useApp.getState().toast('info', problem);
    await dispatch({ type: 'pcb.placement.lock', projectId: project.id, boardId, partId: part.id, locked: !placement.locked, expected: placement });
  };
  return <>
    <figure className="pcbd-figure">
      <FootprintArt pads={mine} outline={outline} silk={(footprint.silk ?? []).map((line) => line.map((point) => padPosition(placement, point)))} marks={footprint.silkMarks} placement={placement} holes={footprint.holes.map((hole) => ({ at: padPosition(placement, hole.at), diameter: hole.diameter }))} />
      <figcaption>{formatPcbLength(footprint.width, units)} × {formatPcbLength(footprint.height, units)} · {placement.side === 'top' ? 'top side' : 'bottom side, mirrored'} · {placement.rotation}°</figcaption>
    </figure>
    <div className="dt-stats">
      <Stat icon={<Cable size={12} />} label="Pads" value={mine.length} sub={`${wired} wired`} share={<Meter value={mine.length ? wired / mine.length : 0} tone="accent" />} onClick={() => go('pads')} title="Every pad and its net" />
      <Stat icon={<CircleAlert size={12} />} label="Open" value={open.size} sub={open.size ? 'still to route' : 'all connected'} onClick={() => go('pads')} />
      <Stat icon={<Footprints size={12} />} label="Holes" value={footprint.holes.length} sub="mounting" onClick={() => go('footprint')} />
    </div>
    {page && <button className="dt-go pcbd-schematic" onClick={schematic} title="Open its schematic page, with the part ringed">
      <span className="ico"><Workflow size={16} /></span>
      <span className="grow"><b>See it on the schematic</b><i>Page {page.name} · {page.board}</i></span>
      <ArrowUpRight size={14} />
    </button>}
    <button className={'dt-go pcbd-lock' + (placement.locked ? ' on' : '')} onClick={() => void lock()} aria-pressed={!!placement.locked}>
      <span className="ico">{placement.locked ? <Lock size={16} /> : <Unlock size={16} />}</span>
      <span className="grow"><b>{placement.locked ? 'Position locked' : 'Position free'}</b><i>{placement.locked ? 'Clicks and drags cannot move it; routing still works' : 'It can be dragged, turned or taken off'}</i></span>
    </button>
    <button className={'dt-source ' + (footprint.verified ? 'buy' : 'make')} onClick={() => go('footprint')}>
      <span className="ico"><Footprints size={16} /></span>
      <span className="grow"><b>{footprint.verified ? 'Sourced footprint' : 'Unverified footprint'}</b><i>{footprint.name ?? 'Generic carrier interface'} · {footprint.models.length} 3D model{footprint.models.length === 1 ? '' : 's'}</i></span>
      <ArrowUpRight size={14} />
    </button>
    <Block title="Module">
      <Fact k="Part">{def.name}</Fact>
      <Fact k="Pads on the board">{footprint.pads.length}{footprint.offboardPins.length ? ` · ${footprint.offboardPins.length} off-board` : ''}</Fact>
    </Block>
    <div className="pcbd-links">
      {focus && <button className="dt-link" onClick={focus}><Scan size={12} />Focus</button>}
      <button className="dt-link" onClick={schematic}><ArrowUpRight size={12} />Schematic</button>
      <button className="dt-link" onClick={robot}><ArrowUpRight size={12} />Robot</button>
      <button className="dt-link pcbd-danger" disabled={!!placement.locked} title={placement.locked ? 'Unlock its position first' : 'Take it off the board'} onClick={remove}><Trash2 size={12} />Take off</button>
    </div>
  </>;
}
