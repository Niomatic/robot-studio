import { designTolerances } from './drawing/featureThreads';
import { describeRef } from './making';
import { manufacturingProcesses } from './makingProcesses';
import { insertHole } from './processGuides';
import { shopOf } from './shops';
import type { FeatureRef, Issue, MakingStep, ModuleLookup, Project } from './types';

/**
 * What a made part asks of its shop that the shop cannot do (brief 174) — the rules of core/processGuides.ts
 * that the design itself can be held to without the kernel: a thread tapped into a print, a fit left as printed
 * or as cut, a tolerance finer than a printer holds, a hole a laser cannot cut. Told to the agent that designs
 * the part, with what to do instead.
 */

const same = (a: FeatureRef, b: FeatureRef): boolean => a.feature === b.feature && a.diameter === b.diameter && (!a.near || !b.near || a.near.every((n, i) => Math.abs(n - b.near![i]) < 0.05));

/** The steps of the kinds given that work on a feature: the ones that name it, or name nothing at all. */
const stepsOn = (steps: MakingStep[], ops: MakingStep['op'][], t: FeatureRef): MakingStep[] => steps.filter((s) => ops.includes(s.op) && (!s.on || s.on.some((r) => same(r, t))));

/** The grade of an ISO 286 class: 7 of "H7", 6 of "g6". */
const grade = (fit: string): number => Number(/(\d+)$/.exec(fit)?.[1] ?? NaN);

export function processIssues(project: Project, lookup: ModuleLookup): Issue[] {
  const issues: Issue[] = [];
  const users = new Map<string, string[]>();
  for (const part of project.parts) users.set(part.moduleId, [...(users.get(part.moduleId) ?? []), part.id]);
  for (const [moduleId, parts] of users) {
    const def = lookup(moduleId);
    const made = def?.manufacturing;
    if (!def || !made || made.process === 'pcb') continue;
    const shop = shopOf(made);
    const steps = made.steps ?? [];
    const tolerances = designTolerances(def);
    const say = (code: string, message: string) => issues.push({ severity: 'warning', code, message: `${def.name}: ${message}`, parts });

    if (shop === '3d-print') {
      // A thread in the plastic itself: no insert is named for that hole.
      const tapped = tolerances.filter((t) => t.feature === 'hole' && t.thread && !stepsOn(steps, ['insert'], t).some((s) => s.on));
      const small = tapped.filter((t) => Number(/^M(\d+(?:\.\d+)?)/i.exec(t.thread!)?.[1]) < 6);
      if (small.length) {
        const names = [...new Set(small.map((t) => t.thread!))];
        const holes = names.map((n) => (insertHole(n) ? `${n}: a Ø${insertHole(n)} hole` : n)).join(', ');
        say('make.print_thread', `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} tapped into a 3D-printed part, where a thread this small strips. Put the thread in metal: a heat-set insert melted in (model the hole at the insert's diameter — ${holes} — and name it in an "insert" step), a nut held in a pocket, or a screw through into a nut. get_process_guide 3d-print has the rule and the table.`);
      }
      if (made.tolerance === 'f') say('make.print_tolerance', 'its general tolerance is f (fine), which a 3D printer does not hold. Give a printed part class c (set_tolerances), and put a tolerance of its own only on what a later step makes to size.');
    }

    // A close fit is made by a step, in every shop that does not cut to size by itself.
    if (shop === '3d-print' || shop === 'laser-cut' || shop === 'sheet-metal') {
      const how = shop === '3d-print' ? 'as printed' : 'as cut';
      const left = tolerances.filter((t) => t.fit && grade(t.fit) <= 8 && !stepsOn(steps, ['ream', 'bore', 'drill', 'mill', 'turn'], t).length);
      if (left.length) say('make.fit_step', `${left.map((t) => `${t.fit} on ${describeRef(t)}`).join(', ')} ${left.length === 1 ? 'is a fit' : 'are fits'} no step of its route makes: ${how}, a hole is not that exact. Add a "ream" or "bore" step that names ${left.length === 1 ? 'it' : 'them'} (set_making) and model the hole to be finished to size — or ask for no more than the shop holds.`);
    }

    if (manufacturingProcesses(made).includes('laser-cut') && made.stock?.form === 'sheet') {
      const thick = made.stock.size[0];
      const named: FeatureRef[] = [...tolerances, ...steps.flatMap((s) => (s.op === 'drill' ? [] : (s.on ?? [])))];
      const drilled = (r: FeatureRef) => stepsOn(steps, ['drill', 'ream', 'bore'], r).some((s) => s.on);
      const tiny = [...new Map(named.filter((r) => r.feature === 'hole' && r.diameter < thick && !drilled(r)).map((r) => [r.diameter, r])).values()];
      if (tiny.length) say('make.laser_hole', `${tiny.map(describeRef).join(', ')} ${tiny.length === 1 ? 'is' : 'are'} smaller than the ${thick} mm sheet is thick: a laser does not cut a hole that small cleanly. Make ${tiny.length === 1 ? 'it' : 'them'} at least ${thick} mm, or drill ${tiny.length === 1 ? 'it' : 'them'} afterwards (a "drill" step that names ${tiny.length === 1 ? 'it' : 'them'}).`);
    }
  }
  return issues;
}
