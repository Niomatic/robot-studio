import { comparable, figureText } from '../compute';
import type { ComputeIssue, ComputeRule } from '../computeBudget';

/**
 * What something to be run states it needs — memory, accelerator memory, a rate of work — against what the computer and the
 * accelerators on it state. A rate is held only to a figure of the same unit and basis: nothing is converted, and a need that
 * no figure of the board can be compared with says so.
 */
export const computeNeeds: ComputeRule = {
  id: 'compute.need',
  title: 'Computer short of what is to run on it',
  what: 'A stated need — memory, accelerator memory, or a rate in a unit and basis the maker states (e.g. TOPS, INT8 sparse) — more than the computer and the accelerators on it state; a rate no stated figure can be compared with is a note.',
  check({ computers }) {
    const issues: ComputeIssue[] = [];
    for (const c of computers) {
      const who = `${c.partId} (${c.def.name})`;
      for (const need of c.needs) {
        const what = need.what ?? 'What is to run';
        const add = (severity: ComputeIssue['severity'], message: string) => issues.push({ rule: this.id, severity, message: `${what}: ${message}`, computer: c.partId, parts: [c.partId] });
        if (need.memory_GB !== undefined) {
          if (c.memory_GB === undefined) add('info', `needs ${need.memory_GB} GB of memory; ${who} states none.`);
          else if (need.memory_GB > c.memory_GB) add('error', `needs ${need.memory_GB} GB of memory; ${who} has ${c.memory_GB} GB.`);
        }
        if (need.accelerator_memory_GB !== undefined) {
          if (c.accelerator_memory_GB === undefined) add('info', `needs ${need.accelerator_memory_GB} GB of accelerator memory; ${who} states none.`);
          else if (need.accelerator_memory_GB > c.accelerator_memory_GB) add('error', `needs ${need.accelerator_memory_GB} GB of accelerator memory; ${who} has ${c.accelerator_memory_GB} GB${c.profile.accelerator?.shared ? ', shared with its system' : ''}.`);
        }
        if (need.performance) {
          const figures = comparable(c.performance, need.performance);
          // A model runs on one accelerator: the best figure, not the sum of separate ones.
          const best = figures.reduce<(typeof figures)[number] | undefined>((a, f) => (!a || f.value > a.value ? f : a), undefined);
          if (!best) {
            const stated = c.performance.map((f) => figureText(f)).join(', ');
            add('info', `needs ${figureText(need.performance)}; ${who} ${stated ? `states ${stated}` : 'states no performance figure'}, which cannot be compared with it — no figure is converted.`);
          } else if (need.performance.value > best.value) {
            add('error', `needs ${figureText(need.performance)}; the most ${who} offers is ${figureText(best)}${best.of === c.partId ? '' : ` (on ${best.of})`}.`);
          }
        }
      }
    }
    return issues;
  },
};
