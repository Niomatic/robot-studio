import { z } from 'zod';
import type { Command } from '@core/commands';
import type { ModuleLookup, Project } from '@core/types';
import { motionDuration, motionOf, valuesAt } from '@core/motion';
import { isRouted, routeWorld } from '@core/routes';
import { wireFacts, wireFrame } from '@core/wires';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec3 } from './schemas';
import { settleWithin } from './settle';

const point = z
  .object({
    part: z.string().describe('The solid part this place is on'),
    pin: z.string().optional().describe('One of its electrical pins: the wire ends in the plug on that pin'),
    port: z.string().optional().describe('One of its mechanical ports'),
    at: vec3.optional().describe('A point in the frame of that part, mm (see get_module for its shape)'),
  })
  .describe('A place the wire runs through. Give pin, port or at — or none for the origin of the part');

const route = z.array(point).min(2).max(60).describe('Where the wire runs, in order: its start, the places where it is tied down along the way (none is allowed), its end');
const length = z.number().positive().describe('Its own length, mm');
const toRoute = (points: z.infer<typeof route>) => points.map((p) => ({ partId: p.part, ...(p.pin !== undefined ? { pin: p.pin } : {}), ...(p.port !== undefined ? { port: p.port } : {}), ...(p.at ? { at: p.at } : {}) }));

/** MCP tools for the wires of the robot: a kind, a route and a length each; how they lie is found by physics. */
export function registerWireTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  const service = () => {
    if (!ctx.wires) throw new Error('Wiring diagnostics are not available in this session.');
    return ctx.wires;
  };
  const wireOf = (id: string) => {
    const part = store.project.parts.find((p) => p.id === id);
    if (!part || !isRouted(part)) throw new Error(`"${id}" is not a wire. list_wires shows the ones there are.`);
    return part;
  };

  tool(
    'add_wire',
    {
      description:
        'Add a wire to the robot (the Wires group). kind is what it is — a module of the "wire" category: a single wire or a pair in a standard size, a servo lead, a hose (search_catalog "wire"). route is where it runs: its two ends are enough — from this pin to that pin — and each place on the way where it is tied down is one more point; every point is on a solid part, so the wire moves with the robot. length is its own length; without it the wire is as long as its route needs, with a little to spare wherever it crosses a joint. From there it finds its shape by physics: it hangs where it is slack, lies against the parts instead of going through them, and is pulled taut where it is too short. Returns its length, what its route needs and its tightest corner; check_wiring says how it lies.',
      write: true,
      input: { kind: z.string().describe('Wire module id, e.g. wire.single.22awg, wire.pair.14awg, wire.servo-lead.22awg'), route, length: length.optional(), name: z.string().optional() },
    },
    (a) => {
      const added = run({ type: 'part.add', moduleId: a.kind, route: toRoute(a.route), ...(a.length !== undefined ? { length: a.length } : {}), ...(a.name ? { name: a.name } : {}) }) as { id: string };
      return { id: added.id, ...wireFacts(store.project, store.lookup, wireOf(added.id)) };
    },
  );

  tool(
    'route_wire',
    { description: 'Lay an existing wire along a new route (replaces all its points). Use it to tie a wire down where it should run, to open a corner that is too tight, or to move it out of the way.', write: true, input: { wire: z.string().describe('Id of the wire'), route } },
    (a) => run({ type: 'wire.route', id: a.wire, route: toRoute(a.route) }),
  );

  tool(
    'set_wire',
    {
      description: 'Change what a wire is: its kind — another standard size of the same wire, or another kind altogether — and its length. Its route stays. length null makes it as long as its route needs again.',
      write: true,
      input: { wire: z.string().describe('Id of the wire'), kind: z.string().optional().describe('Wire module id, e.g. wire.single.18awg'), length: length.nullable().optional() },
    },
    (a) => run({ type: 'wire.set', id: a.wire, ...(a.kind !== undefined ? { kind: a.kind } : {}), ...(a.length !== undefined ? { length: a.length } : {}) }),
  );

  tool(
    'list_wires',
    {
      description:
        'The wires of the robot: kind, the two ends, thickness, length (own_length: it was given; otherwise it follows the route), what the route needs with the robot as it is built, what the wire has to spare, its tightest corner and the bend its kind allows. With "wire", also the points of that one — as given and in world coordinates.',
      input: { wire: z.string().optional().describe('Id of one wire, for its points') },
    },
    (a) => {
      const { project, lookup } = store;
      const frame = wireFrame(project, lookup);
      const wires = project.parts.filter(isRouted).map((part) => ({ id: part.id, name: part.name, module: part.moduleId, ...wireFacts(project, lookup, part, frame) }));
      if (a.wire === undefined) return { wires };
      const one = wireOf(a.wire);
      const world = routeWorld(project, lookup, one);
      return { wires: wires.filter((w) => w.id === one.id), route: one.route.map((p, i) => ({ part: p.partId, ...(p.pin !== undefined ? { pin: p.pin } : {}), ...(p.port !== undefined ? { port: p.port } : {}), ...(p.at ? { at: p.at } : {}), world: world[i] })) };
    },
  );

  tool(
    'check_wiring',
    {
      description:
        'Wiring diagnostics: every wire (or one) as it really lies — found by physics from its route and its length — against the solids of the robot. For each wire: its facts; "short_mm" — how much longer it would have to be to reach (0: it reaches); "connections" — the overlap each end has with the part it joins (a plug on its pins, a lead coming out of a servo), which is expected and never an error; and "through" — every place it still runs through a solid or is pressed into one: which part, how far along the wire and over what length, how deep, where in world coordinates, and "clear_by", the shortest move (mm, world) that takes it out of that solid there. You decide what to do: give it more length (set_wire), tie it down beside the solid or nearer to a joint (route_wire), or let settle_wires mend its route. Checked in the pose the robot stands in; with "motion", also at eight moments of that motion, each finding saying when. A wire is laid once for what its shape depends on and kept; one wire asked for by "wire" is laid ahead of everything else and answers in about a second. All the wires of a robot that has hundreds of them take a minute or more the first time: the answer is then "pending" — the laying goes on, list_background_jobs shows how far it is — and the same call again gives the result.',
      input: { wire: z.string().optional().describe('Id of one wire; default: all of them'), motion: z.string().optional().describe('Also check while this motion plays (id or name)') },
    },
    (a) => {
      const { project, lookup } = store;
      if (a.wire !== undefined) wireOf(a.wire);
      const only = a.wire === undefined ? undefined : [a.wire];
      return settleWithin(checked(project, lookup, only, a.motion), 'Laying and checking the wires', 'check_wiring again (the wires laid by then are kept)');
    },
  );

  /** The wires (or the ones named) as they lie against the solids: standing, and at eight moments of a motion when one is named. */
  async function checked(project: Project, lookup: ModuleLookup, only: string[] | undefined, during: string | undefined) {
    const reports = (await service().check(project, lookup, only)).map(({ hits, ...r }) => ({ ...r, short_at_s: undefined as number | undefined, through: hits.map((h) => ({ ...h })) as (Record<string, unknown> & { part: string; depth_mm: number })[] }));
    let pose = 'as the robot stands';
    if (during !== undefined) {
      const motion = motionOf(project, during);
      const duration = motionDuration(motion);
      const moments = Array.from({ length: 8 }, (_, i) => Math.round(((duration * i) / 8) * 1000) / 1000);
      pose = `as the robot stands, and at ${moments.length} moments of ${motion.name}`;
      for (const at_s of moments) {
        for (const moving of await service().check(project, lookup, only, valuesAt(motion, at_s))) {
          const report = reports.find((r) => r.id === moving.id)!;
          if (moving.short_mm > report.short_mm) Object.assign(report, { short_mm: moving.short_mm, short_at_s: at_s });
          for (const hit of moving.hits) {
            // One entry per solid: the deepest it gets while the motion plays, and when.
            const known = report.through.find((h) => h.part === hit.part);
            if (!known) report.through.push({ ...hit, at_s });
            else if (hit.depth_mm > known.depth_mm) Object.assign(known, hit, { at_s });
          }
        }
      }
    }
    const wires = reports.map((r) => ({ ...r, ok: !r.through.length && r.short_mm <= 0.5 }));
    return { pose, wires: wires.length, clear: wires.filter((w) => w.ok).length, clashing: wires.filter((w) => w.through.length).map((w) => w.id), too_short: wires.filter((w) => w.short_mm > 0.5).map((w) => w.id), wiring: wires };
  }

  tool(
    'settle_wires',
    {
      description:
        'Let the studio mend roughly laid routes: where the line a wire was laid along runs through a solid, the wire is tied down on that very solid, just outside its surface — so it stays clear of it when that part moves — and that is repeated until the line is clear or nothing more helps. Without "wires", every wire whose route runs into something. Each wire changed is one undo step. Returns, per wire, the ties added and moved and what its route still runs into: lay those again yourself with route_wire. It mends a route; it does not find a better one.',
      write: true,
      input: { wires: z.array(z.string()).optional().describe('Wire ids; default: every wire whose route runs into something') },
    },
    async (a) => ({ settled: await service().settle(a.wires, 'mcp') }),
  );
}
