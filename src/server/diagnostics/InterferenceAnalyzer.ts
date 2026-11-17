import { createHash } from 'node:crypto';
import { partWorldBounds } from '@core/geometry';
import { MIN_INTERFERENCE_MM3, interferenceIssue, overlappingPairs, relativeMove, toWorld, type Interference, type Pose } from '@core/interference';
import { stepAssets, type Feature } from '@core/solid';
import { moduleFeatures } from '@core/solidShape';
import type { Issue, ModuleDef, ModuleLookup, Project } from '@core/types';
import type { KernelApi, PairQuery, PairResult } from '../kernel/Kernel';
import { mechanicalInputs, type Analyzer } from './Analyzer';

/** Small enough that mesh requests from the UI are never stuck behind a long run for long. */
const BATCH = 24;
const RESULTS_KEPT = 50_000;

/** A part somewhere in the world: all the interference test needs to know about it. */
export interface PlacedPart {
  id: string;
  def: ModuleDef;
  pose: Pose;
}

interface Shaped extends PlacedPart {
  key: string;
  features: Feature[];
}

interface Pair {
  a: Shaped;
  b: Shaped;
  cacheKey: string;
  query: PairQuery;
}

export interface InterferenceReport {
  hits: Interference[];
  /** Modules the kernel could not build as a solid, with the parts that therefore went untested. */
  unbuildable: { name: string; error: string; parts: string[] }[];
}

/**
 * Finds parts that occupy the same space, by intersecting their real solids in the CAD
 * kernel. Bounding boxes only pick the pairs worth asking about. Results are remembered
 * per pair of shapes in a given relative pose, so six identical legs cost one, and moving
 * the whole robot costs nothing.
 */
export class InterferenceAnalyzer implements Analyzer {
  readonly id = 'interference';
  readonly label = 'Interference between parts';
  readonly depends = mechanicalInputs;
  private shapes = new WeakMap<ModuleDef, { key: string; features: Feature[] }>();
  private results = new Map<string, PairResult>();

  constructor(private kernel: KernelApi, private assetsFor: (features: Feature[]) => Record<string, Uint8Array>) {}

  private shapeOf(def: ModuleDef): { key: string; features: Feature[] } {
    let known = this.shapes.get(def);
    if (!known) {
      const features = moduleFeatures(def);
      known = { features, key: createHash('sha1').update(JSON.stringify(features)).digest('hex').slice(0, 20) };
      this.shapes.set(def, known);
    }
    return known;
  }

  /** Every pair whose boxes overlap, as a kernel query. The shape with the smaller key is always `a`, so (a, b) and (b, a) share a result. */
  private pairsOf(parts: Shaped[], only?: (a: string, b: string) => boolean): Pair[] {
    const boxes = parts.map((p) => partWorldBounds(p.def, p.pose));
    const pairs: Pair[] = [];
    for (const [i, j] of overlappingPairs(boxes)) {
      if (only && !only(parts[i].id, parts[j].id)) continue;
      const [a, b] = parts[i].key <= parts[j].key ? [parts[i], parts[j]] : [parts[j], parts[i]];
      const move = relativeMove(a.pose, b.pose);
      pairs.push({ a, b, cacheKey: `${a.key}|${b.key}|${move.angle}|${move.axis.join(',')}|${move.by.join(',')}`, query: { a: a.key, b: b.key, move } });
    }
    return pairs;
  }

  private async solve(pairs: Pair[], isStale: () => boolean): Promise<void> {
    for (let i = 0; i < pairs.length && !isStale(); i += BATCH) {
      const batch = pairs.slice(i, i + BATCH);
      const used: Record<string, Feature[]> = {};
      for (const p of batch) {
        used[p.a.key] = p.a.features;
        used[p.b.key] = p.b.features;
      }
      const assets = this.assetsFor(Object.values(used).flat().filter((f) => stepAssets([f]).length > 0));
      const out = await this.kernel.interference(used, assets, batch.map((p) => p.query));
      if (this.results.size + out.length > RESULTS_KEPT) this.results.clear();
      batch.forEach((p, n) => this.results.set(p.cacheKey, out[n]));
    }
  }

  /**
   * Tests placed parts against each other. `only` limits the test to some pairs (a joint
   * sweep only needs the moving parts against the rest).
   */
  async check(parts: PlacedPart[], isStale: () => boolean = () => false, only?: (a: string, b: string) => boolean): Promise<InterferenceReport> {
    const shaped: Shaped[] = [];
    for (const part of parts) {
      const shape = this.shapeOf(part.def);
      if (shape.features.length) shaped.push({ ...part, ...shape });
    }
    const pairs = this.pairsOf(shaped, only);
    const todo = new Map<string, Pair>();
    for (const p of pairs) if (!this.results.has(p.cacheKey)) todo.set(p.cacheKey, p);
    if (todo.size) await this.solve([...todo.values()], isStale);

    const hits: Interference[] = [];
    const unbuildable = new Map<string, { name: string; error: string; parts: Set<string> }>();
    for (const { a, b, cacheKey } of pairs) {
      const r = this.results.get(cacheKey);
      if (!r) continue;
      if (r.error) {
        // The kernel names the shape it could not build: one note per module, not one per pair.
        const culprit = r.shape === b.key ? b : a;
        const entry = unbuildable.get(culprit.key) ?? { name: culprit.def.name, error: r.error, parts: new Set<string>() };
        entry.parts.add(culprit.id);
        unbuildable.set(culprit.key, entry);
      } else if (r.volume_mm3 >= MIN_INTERFERENCE_MM3) {
        hits.push({ a: a.id, b: b.id, volume_mm3: r.volume_mm3, at: toWorld(a.pose, r.center), size: r.size });
      }
    }
    return { hits, unbuildable: [...unbuildable.values()].map((u) => ({ ...u, parts: [...u.parts] })) };
  }

  async analyze(project: Project, lookup: ModuleLookup, isStale: () => boolean): Promise<Issue[]> {
    const parts: PlacedPart[] = [];
    const names = new Map<string, string>();
    for (const part of project.parts) {
      const def = lookup(part.moduleId);
      // shortcut: a wire is a line that bends with the robot, not a solid — it is not tested for interference; test it once wires have a swept solid.
      if (!def || part.visible === false || part.route) continue;
      parts.push({ id: part.id, def, pose: part });
      names.set(part.id, def.name);
    }
    const report = await this.check(parts, isStale);
    return [
      ...report.hits.map((hit) => interferenceIssue(hit, (id) => names.get(id) ?? id)),
      ...report.unbuildable.map(
        (u): Issue => ({
          severity: 'info',
          code: 'assembly.unchecked',
          message: `${u.name} could not be built as a solid, so ${u.parts.join(', ')} ${u.parts.length > 1 ? 'are' : 'is'} not tested for interference (${u.error}).`,
          parts: u.parts,
        }),
      ),
    ];
  }
}
