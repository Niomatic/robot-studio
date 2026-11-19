import type { Issue, ModuleLookup, Project } from '@core/types';
import { clashIssue } from '@core/wireClash';
import type { WireService } from '../wires/WireService';
import { mechanicalInputs, type Analyzer } from './Analyzer';

/** The most clashes listed one by one for a single wire: a wire laid straight through the robot has one cause. */
const LISTED = 4;
/** Short by less than this, a wire reaches. */
const REACHES_MM = 0.5;

/**
 * The wires as they lie in the pose the robot stands in: a wire that runs through a part
 * (or is pressed into one) is an issue, with the place and the shortest way out, and so is
 * one that is too short to reach. Where a wire joins the part at its end is its connection
 * and is not reported (brief 55).
 *
 * While the wires are not shown (`shown`: the Wires group is hidden) they are not worked on
 * at all (brief 207): nothing is laid, nothing is reported — and it runs again when they are
 * shown again, which is why being shown is one of the things its answer depends on.
 */
export class WireAnalyzer implements Analyzer {
  readonly id = 'wires';
  readonly label = 'Wires against the solids';
  readonly depends = (project: Project): readonly unknown[] => [...mechanicalInputs(project), this.shown()];

  constructor(private wires: WireService, private shown: () => boolean = () => true) {}

  async analyze(project: Project, lookup: ModuleLookup, isStale: () => boolean): Promise<Issue[]> {
    if (!this.shown()) {
      this.wires.forget('diagnostics');
      return [];
    }
    // A robot of hundreds of wires takes a while to lay: a run that a newer change has overtaken stops waiting, and lets go of the wires only it wanted.
    const reports = await this.wires.check(project, lookup, undefined, undefined, { asker: 'diagnostics', isStale });
    return reports.flatMap((wire) => {
      const worst = [...wire.hits].sort((a, b) => b.depth_mm - a.depth_mm);
      const issues = worst.slice(0, LISTED).map((hit) => clashIssue(wire, hit));
      if (worst.length > LISTED) issues.push({ severity: 'warning', code: 'wire.more', message: `${wire.name} (${wire.id}) runs into ${worst.length - LISTED} more places. Lay it again rather than mending it place by place.`, parts: [wire.id] });
      // A wire shorter than its own route is said by the design rules already; this is the one that is too short for the pose.
      if (wire.short_mm > REACHES_MM && wire.spare_mm >= 0) {
        issues.push({
          severity: 'error',
          code: 'wire.short',
          message: `${wire.name} (${wire.id}) is ${wire.short_mm} mm too short for the pose the robot stands in: its ${wire.length_mm} mm are pulled taut. Give it more length, or tie it down nearer to the joint it crosses.`,
          parts: [wire.id],
        });
      }
      return issues;
    });
  }
}
