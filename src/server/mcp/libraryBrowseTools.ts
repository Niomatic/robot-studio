import { z } from 'zod';
import { libraryOfPart, libraryOutline, libraryOutlines, libraryParts } from '@core/library/browse';
import { partDrawing, partDrawingSvg } from '@core/library/partDrawing';
import type { ModuleDef } from '@core/types';
import type { ToolRegistrar } from '../mcp';

const brief = (def: ModuleDef) => ({
  moduleId: def.id,
  name: def.name,
  ...(def.subcategory ? { kind: def.subcategory } : {}),
  ...(def.standard ? { standard: def.standard } : {}),
  specs: def.specs,
  ...(def.mass_g !== undefined ? { mass_g: def.mass_g } : {}),
});

const known = () => libraryOutlines().map((library) => library.id).join(', ');

/**
 * MCP tools for looking into the standard libraries (brief 149): what a library holds, its
 * parts as a list that is paged and searched, and the dimension drawing of a part. They read
 * the same outline the window's Add dialog shows. Everything about one part is get_module.
 */
export function registerLibraryBrowseTools(tool: ToolRegistrar, lookup: (moduleId: string) => ModuleDef | undefined): void {
  tool(
    'get_library',
    {
      description:
        'One standard library opened: what it is, where it comes from, how many parts it makes, and its groups — a family of fasteners (ISO 4762 socket head cap screws), a kind of bearing (deep-groove ball bearings), a kind of board component (thick-film chip resistors). Each group says what it is and where it is used, its standard, what its sizes run over, how many parts it has and where its table was read. list_libraries gives the ids; list_library_parts lists the parts of a library or of one of its groups.',
      input: { library: z.string().describe('The id of a library, as list_libraries gives it: "robotstudio.fasteners", "robotstudio.bearings", "robotstudio.passives"') },
    },
    (a) => {
      const library = libraryOutline(a.library);
      if (!library) throw new Error(`There is no library "${a.library}". The libraries in effect: ${known()}.`);
      return { ...library, next: 'list_library_parts { library, group } lists the parts of a group; get_module gives everything about one part; get_dimension_drawing its drawing.' };
    },
  );

  tool(
    'list_library_parts',
    {
      description:
        'The standard parts of a library as a list: all of them, the parts of one group (group: an id from get_library — "iso4762", "deep-groove-ball", "resistor.chip"), or the ones a search finds (query: words, a designation such as "6204-2RS", a standard and a size such as "ISO 4762 M4x16" — the part a query names comes first). Page through a long list with offset and limit; total says how many there are. Each part has its moduleId (use it with add_part or get_module), its name, its standard and its specs. A board component is listed once for each package, with a typical value: any standard value is made with standard_component.',
      input: {
        library: z.string().describe('The id of the library'),
        group: z.string().optional().describe('Only the parts of this group'),
        query: z.string().optional().describe('Search inside the library, or inside the group'),
        offset: z.number().int().min(0).optional().describe('How many parts to skip; default 0'),
        limit: z.number().int().min(1).max(200).optional().describe('How many to return; default 50'),
      },
    },
    (a) => {
      const library = libraryOutline(a.library);
      if (!library) throw new Error(`There is no library "${a.library}". The libraries in effect: ${known()}.`);
      if (a.group && !library.groups.some((group) => group.id === a.group)) throw new Error(`${library.name} has no group "${a.group}". Its groups: ${library.groups.map((group) => group.id).join(', ')}.`);
      const offset = a.offset ?? 0, limit = a.limit ?? 50;
      const { total, parts } = libraryParts(a.library, { group: a.group, query: a.query, offset, limit })!;
      const group = a.group && library.groups.find((item) => item.id === a.group);
      return {
        library: library.id,
        ...(group ? { group: group.id, groupName: group.name, ...(group.note ? { note: group.note } : {}) } : {}),
        total,
        offset,
        shown: parts.length,
        ...(offset + parts.length < total ? { nextOffset: offset + parts.length } : {}),
        parts: parts.map(brief),
      };
    },
  );

  tool(
    'get_dimension_drawing',
    {
      description:
        'The dimension drawing of a standard part, drawn from its own data: a view along its axis and one onto its end, with the sizes its table gives written on them — D, d and B of a bearing; dk, k, L and the thread of a screw; s and m of a nut; the groove diameter of a retaining ring. Returns every size with its letter and what it is, and with svg: true the drawing itself as SVG (black on white, a few kilobytes). It exists for a part whose shapes all stand along one axis — bearings, fasteners, spacers, pulleys, rods — and not for a board or a motor; a part made here has its manufacturing drawing instead (get_drawing).',
      input: { moduleId: z.string().describe('A module id: of a library part, or of the catalog'), svg: z.boolean().optional().describe('Also return the drawing as SVG text') },
    },
    (a) => {
      const def = lookup(a.moduleId);
      if (!def) throw new Error(`Module "${a.moduleId}" is not in the catalog or a library. Use search_catalog or list_library_parts to find valid ids.`);
      const drawing = partDrawing(def);
      if (!drawing) throw new Error(`${def.name} has no dimension drawing: it is not drawn about one axis (a board, a motor, a rod end)${def.manufacturing ? ' — it is made here, so get_drawing gives its manufacturing drawing' : ''}. get_module gives its sizes as numbers.`);
      return {
        moduleId: def.id,
        name: def.name,
        view: drawing.style === 'section' ? 'Cut along its axis (hatched), with a view onto its end beside it' : 'Seen from the side, hidden edges dashed, with a view onto its end beside it',
        dimensions: drawing.dims.map((dim) => ({ ...(dim.letter ? { letter: dim.letter } : {}), value: dim.value, ...(typeof dim.value === 'number' ? { unit: 'mm' } : {}), what: dim.what })),
        ...(a.svg ? { svg: partDrawingSvg(def) } : {}),
      };
    },
  );
}

/** What a module's details say about where it comes from and how it can be looked at: added to get_module's answer. */
export function libraryFacts(def: ModuleDef): Record<string, unknown> {
  const from = libraryOfPart(def.id);
  return {
    ...(from ? { library: { id: from.library.id, name: from.library.name, group: from.group.id, groupName: from.group.name } } : {}),
    ...(partDrawing(def) ? { dimensionDrawing: 'get_dimension_drawing gives its dimension drawing' } : {}),
  };
}
