import { boardOfPart, projectBoards } from '@core/boards';
import { electricalRole, partsForElectricalRole } from '@core/electricalRole';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import type { McpContext, ToolRegistrar } from '../mcp';

/** Robot-specific inventory; cross-listing a mounted module never duplicates the part. */
export function registerElectricalTools(tool: ToolRegistrar, { store }: McpContext): void {
  tool('get_schematic_structure', { description: 'The four schematic groups: Control boards with named drawing pages, Actuators, Batteries and predefined Modules. Devices have one external-pin view, not editable internal sheet trees. A board-mounted module is the same part in both views. Each sheet and device has editedAt: when what the schematic shows of it last changed (absent or null when no edit was recorded). Use set_ui_state with schematicSection, boardId, schematicSheetId and schematicAssemblyId to navigate, and schematicList to show a group or a board as a list page.' }, () => {
    const project = store.project;
    const inventory = (role: 'actuator' | 'battery' | 'module') => partsForElectricalRole(project, store.lookup, role).map((part) => ({ id: part.id, name: part.name, moduleId: part.moduleId, assemblyId: part.assemblyId ?? null, boardId: boardOfPart(project, part.id), sheet: schematicSheetOfPart(project, part.id), editedAt: part.schematicEditedAt ?? null }));
    return { groups: [
      { id: 'boards', name: 'Control boards', boards: projectBoards(project).map((board) => ({ id: board.id, name: board.name, sheets: boardSheets(project, board.id) })) },
      { id: 'actuators', name: 'Actuators', parts: inventory('actuator') },
      { id: 'batteries', name: 'Batteries', parts: inventory('battery') },
      { id: 'modules', name: 'Modules', internalDefinition: 'predefined', parts: inventory('module') },
    ], unassignedComponents: project.parts.filter((part) => electricalRole(store.lookup(part.moduleId)) === 'component' && boardOfPart(project, part.id) === null).map((part) => part.id) };
  });
}
