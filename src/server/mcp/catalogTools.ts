import { z } from 'zod';
import type { Command } from '@core/commands';
import { boundsSize, footprintSize, geometryBounds } from '@core/geometry';
import { libraryModule, searchCatalog } from '@core/library';
import { libraryOutlines, libraryParts } from '@core/library/browse';
import { WIDE_BOX, wideBox } from '@core/schematic';
import { TEMPLATES, TEMPLATE_FAMILY_LABEL, TEMPLATE_MATERIALS, buildTemplateModule } from '@core/templates';
import type { ModuleDef } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';
import { libraryFacts } from './libraryBrowseTools';
import { categories, moduleSchema, processes } from './schemas';

function moduleBrief(m: ModuleDef) {
  return {
    id: m.id,
    name: m.name,
    category: m.category,
    ...(m.subcategory ? { subcategory: m.subcategory } : {}),
    domain: m.domain,
    specs: m.specs,
    ...(m.pins?.length ? { pins: m.pins.length } : {}),
    ...(m.ports?.length ? { ports: m.ports.map((p) => p.id) } : {}),
    ...(m.source && m.source !== 'builtin' ? { source: m.source } : {}),
  };
}

/** MCP tools for the module catalog: finding modules, and defining custom ones from primitives or templates. */
export function registerCatalogTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool(
    'search_catalog',
    {
      description:
        'Search the module catalog (built-in standard parts, the standard libraries, the user library and this project\'s custom parts). Every word of the query must match the id, name, tags or specs; a bearing is also found by its designation as any maker writes it, and by its size, a fastener by its standard or kind and its size. Examples: "608", "6204-2RS", "NU 205", "20x47x14", "ISO 4762 M4x16", "M3x10 SHCS", "DIN 471 20", "nema17", "stepper driver", "bore_mm 8". library narrows it to the parts of one standard library; offset pages through a long answer. get_module gives everything about one of the modules found.',
      input: {
        query: z.string().optional(),
        category: z.enum(categories).optional(),
        domain: z.enum(['mechanical', 'electronic', 'electromechanical']).optional(),
        library: z.string().optional().describe('Only the parts of this standard library: an id from list_libraries'),
        offset: z.number().int().min(0).optional().describe('How many of the modules found to skip; default 0'),
        limit: z.number().int().min(1).max(100).optional().describe('Default 25'),
      },
    },
    (a) => {
      const all = [...store.catalog, ...store.project.customModules];
      // The bearings and fasteners of the standard libraries are made, not listed: the one a query names comes first.
      const inLibrary = a.library ? libraryParts(a.library, { query: a.query }) : undefined;
      if (a.library && !inLibrary) throw new Error(`There is no library "${a.library}". The libraries in effect: ${libraryOutlines().map((library) => library.id).join(', ')}.`);
      const hits = inLibrary ? inLibrary.parts.filter((m) => (!a.category || m.category === a.category) && (!a.domain || m.domain === a.domain)) : searchCatalog(all, a);
      const offset = a.offset ?? 0;
      const made = hits.some((m) => m.category === 'bearing' && libraryModule(m.id)), fasteners = hits.some((m) => m.category === 'fastener' && libraryModule(m.id));
      const limit = a.limit ?? 25;
      const byCategory: Record<string, number> = {};
      for (const m of hits) byCategory[m.category] = (byCategory[m.category] ?? 0) + 1;
      // Standard resistors, capacitors and inductors are made from a choice, not listed: say where they are.
      const standard = a.category === 'passive' || /resist|capacit|induct|tantal|electroly|ceramic|mlcc|ohm|farad|henry|\b(0402|0603|0805|1206|1210|2512)\b/i.test(a.query ?? '');
      const page = hits.slice(offset, offset + limit);
      return { total: hits.length, ...(offset ? { offset } : {}), shown: page.length, ...(offset + page.length < hits.length ? { nextOffset: offset + page.length } : {}), byCategory, modules: page.map(moduleBrief), ...(made ? { bearings: 'Bearings come from the standard library: find_bearing gives the one a designation names, or the ones that fit a bore and a housing; list_standard_bearings shows the series.' } : {}), ...(fasteners ? { fasteners: 'Screws, nuts, washers, retaining rings and pins come from the standard library: find_fastener gives the one a standard and a size name ("ISO 4762 M4x16"), the standard lengths of a size, or the ones that fit a need; list_standard_fasteners shows the families.' } : {}), ...(standard ? { standardLibrary: 'Resistors, capacitors and inductors of standard values and packages are not listed here one by one. list_standard_components shows what there is; standard_component gives the module id for a package and a value.' } : {}) };
    },
  );

  tool(
    'get_module',
    {
      description: 'Everything about one module — of the catalog, of a standard library (a bearing, a fastener, a board component), of the user library or of this project: what it is, its standard, its specs, its electrical pins (kind, voltage limits, functions), its mechanical ports (position and axis in module space), its mass and overall size, the library and group it comes from, and whether it has a dimension drawing (get_dimension_drawing).',
      input: { moduleId: z.string(), includeGeometry: z.boolean().optional().describe('Also return the 3D primitives (large)') },
    },
    (a) => {
      const def = store.lookup(a.moduleId);
      if (!def) throw new Error(`Module "${a.moduleId}" is not in the catalog. Use search_catalog to find valid ids.`);
      const { geometry, ...rest } = def;
      const b = geometryBounds(geometry);
      return { ...rest, ...libraryFacts(def), bounds: b, size_mm: boundsSize(b).map((n) => Math.round(n * 100) / 100), footprint_mm: def.pins?.length ? footprintSize(def) : undefined, ...(a.includeGeometry ? { geometry } : {}) };
    },
  );

  tool(
    'define_module',
    {
      description:
        'Create or replace a custom module from primitives (box, cylinder, tube, sphere, extrude). Primitives are centred on their position; cylinder/tube/extrude run along local +Z. Give pins to make it electrical and ports to make it mateable. Name each pin with the short label printed on the board ("EN", "VIN", "IO17"): its schematic box is as wide as the longest pin names, and the answer says when it comes out wider than ' + WIDE_BOX + '. scope "project" keeps it in this project; "library" saves it for every project.',
      write: true,
      input: { module: moduleSchema, scope: z.enum(['project', 'library']).optional().describe('Default "project"'), place: z.boolean().optional().describe('Also add one instance to the assembly') },
    },
    (a) => {
      let out: Record<string, unknown>;
      let defined: ModuleDef | undefined;
      if (a.scope === 'library') {
        defined = store.defineLibraryModule(a.module);
        out = { id: defined.id, scope: 'library' };
      } else {
        out = { ...run({ type: 'module.define', module: a.module }), scope: 'project' };
        defined = store.lookup(a.module.id);
      }
      const wide = defined && wideBox(defined);
      if (wide) out.schematic = `Its box on the schematic is ${wide.width} wide, more than ${WIDE_BOX}: shorten the longest pin names (${wide.pins.map((name) => `"${name}"`).join(', ')}) to the labels printed on the board, and say what a pin is for in the description.`;
      if (a.place) out.part = run({ type: 'part.add', moduleId: a.module.id });
      return out;
    },
  );

  tool('list_templates', { description: 'Parametric starting shapes with their families, parameter ranges and available materials.' }, () => ({
    materials: TEMPLATE_MATERIALS.map((m) => ({ id: m.id, name: m.name })),
    families: TEMPLATE_FAMILY_LABEL,
    templates: TEMPLATES.map((t) => ({
      id: t.id,
      name: t.name,
      family: t.family,
      recommendedProcess: t.recommendedProcess,
      description: t.description,
      params: t.params.map((d) => ({ key: d.key, label: d.label, unit: d.unit, default: d.default, min: d.min, max: d.max })),
    })),
  }));

  tool(
    'create_parametric_part',
    {
      description: 'Generate a custom mechanical part from a template and (by default) place it in the assembly. Omitted parameters use the template defaults. Reuse the same moduleId to edit an existing custom part — all its instances update.',
      write: true,
      input: {
        template: z.string().describe('Template id from list_templates'),
        params: z.record(z.string(), z.number()).optional(),
        material: z.string().optional().describe('aluminium (default), steel, pla, petg, acrylic, plywood'),
        process: z.enum(processes).optional().describe('How it will be made; defaults to the starting shape recommendation or the usual process for the material'),
        name: z.string().optional(),
        moduleId: z.string().optional(),
        place: z.boolean().optional().describe('Default true'),
        assemblyId: z.string().optional().describe('Sub-assembly to place it in'),
      },
    },
    async (a) => {
      const def = buildTemplateModule({ template: a.template, params: a.params, material: a.material, process: a.process, name: a.name, id: a.moduleId });
      const exists = store.project.customModules.some((m) => m.id === def.id);
      const place = a.place !== false && !exists;
      const about = { params: def.parametric?.params, manufacturing: def.manufacturing, ports: def.ports?.map((p) => p.id) };
      // Templates with solid features go through the kernel, which measures the real volume and mass.
      if (def.solid) return { ...(await ctx.solids.defineModule(def, 'mcp', { place, assemblyId: a.assemblyId })), ...about };
      const defined = run({ type: 'module.define', module: def });
      return { moduleId: def.id, replaced: defined.replaced, mass_g: def.mass_g, ...about, ...(place ? { part: run({ type: 'part.add', moduleId: def.id, assemblyId: a.assemblyId }) } : {}) };
    },
  );
}
