import { makeLookup } from '@core/project';
import { schematicPartLocation } from '@core/schematicLocation';
import { useApp } from '@/state/store';

/** The part card and net endpoints follow the same shared navigation state as MCP. */
export function showSchematicPart(id: string): void {
  const state = useApp.getState();
  if (!state.project) return;
  const lookup = makeLookup(state.project, (moduleId) => state.catalog.find((def) => def.id === moduleId));
  const target = schematicPartLocation(state.project, lookup, id);
  if (!target) { state.toast('info', `Assign ${id} to a control board and sheet to place it on a schematic.`); return; }
  state.setWorkspace('schematic');
  state.setSchematicView(target);
  state.select([id]);
}
