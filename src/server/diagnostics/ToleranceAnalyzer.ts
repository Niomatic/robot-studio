import { describeTolerance } from '@core/drawing/bores';
import type { Issue, ModuleLookup, Project } from '@core/types';
import type { DrawingService } from '../solids/DrawingService';
import type { Analyzer } from './Analyzer';

/**
 * Tolerances are put on features by what they are — "the Ø8 hole through this point" — so
 * a part that is edited can leave one pointing at nothing. This finds those on the real
 * solids: a tolerance nobody can apply is a drawing that silently says less than it was
 * meant to.
 */
export class ToleranceAnalyzer implements Analyzer {
  readonly id = 'tolerances';

  constructor(private drawings: DrawingService) {}

  async analyze(project: Project, lookup: ModuleLookup, isStale: () => boolean): Promise<Issue[]> {
    const issues: Issue[] = [];
    for (const moduleId of new Set(project.parts.map((p) => p.moduleId))) {
      if (isStale()) break;
      const def = lookup(moduleId);
      if (!def?.manufacturing?.tolerances?.length || !def.solid) continue;
      const stray = await this.drawings.strayTolerances(def).catch(() => []);
      for (const t of stray) {
        issues.push({
          severity: 'warning',
          code: 'drawing.unmatched',
          message: `${def.name}: the tolerance on ${describeTolerance(t)} applies to nothing — the part has no such ${t.feature}${t.near ? ' on an axis through that point' : ''}. Read the part's holes with get_drawing and set its tolerances again.`,
          parts: project.parts.filter((p) => p.moduleId === moduleId).map((p) => p.id),
        });
      }
    }
    return issues;
  }
}
