import { projectBoards, projectForBoard } from './boards';
import { ratsnest } from './pcb';
import type { Issue, ModuleLookup, Project } from './types';
import { pcbZoneFillStatus } from './pcbZones';
import { pcbGraphicIssues } from './pcbGraphics';

/** Board membership and local copper are checked independently of cable nets. */
export function boardIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const issues: Issue[] = [];
  for (const board of projectBoards(project)) {
    const local = projectForBoard(project, board.id);
    issues.push(...pcbGraphicIssues(local.pcb, board.id, board.name));
    if ((local.pcb.zones?.length || local.pcb.teardrops) && pcbZoneFillStatus(project, lookup, board.id) !== 'current') issues.push({ severity: 'warning', code: 'pcb.zones.refill', boardId: board.id, message: `${board.name}: ${local.pcb.zones?.length ? 'the copper regions are' : 'the teardrops are'} out of date — rebuild the regions (B, or fill_pcb_zones) before you trust the copper or order the board. Until then the board keeps their last fill.` });
    if (Object.keys(local.pcb.placements).length) {
      const missing = local.parts.filter((p) => lookup(p.moduleId)?.pins?.length && !local.pcb.placements[p.id] && local.nets.some((n) => n.nodes.some((nd) => nd.partId === p.id)));
      if (missing.length) issues.push({ severity: 'info', code: 'pcb.unplaced', boardId: board.id, message: `${board.name}: ${missing.length} wired member${missing.length > 1 ? 's need' : ' needs'} a footprint placement (${missing.slice(0, 6).map((p) => p.id).join(', ')}).`, parts: missing.map((p) => p.id) });
    }
    if (!local.pcb.traces.length) continue;
    const open = ratsnest(local, lookup);
    if (!open.length) continue;
    const nets = [...new Set(open.map((line) => line.net))];
    issues.push({ severity: 'warning', code: 'pcb.unrouted', boardId: board.id, message: `${board.name}: ${open.length} connection${open.length > 1 ? 's are' : ' is'} not routed yet (${nets.slice(0, 4).join(', ')}${nets.length > 4 ? ` and ${nets.length - 4} more nets` : ''}). Route the board again, or draw the missing traces.`, net: nets[0] });
  }
  return issues;
}
