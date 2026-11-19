import { EventEmitter } from 'node:events';
import { countIssues, diffIssues, issueKey, sortIssues, type DiagnosticsState } from '@core/diagnostics';
import type { Issue, Project } from '@core/types';
import { isJobAbort, Jobs } from '../jobs/Jobs';
import type { ProjectStore } from '../store';
import type { Analyzer } from './Analyzer';

/** Edits that come in a burst (an agent's run of calls) are analysed once, after it; a run in flight gives way to a newer change. */
const DEBOUNCE_MS = 60;
const LOG_KEPT = 200;

/** What happened to the design since an agent was last told, as attached to the answer of its tool call. */
export interface Feedback {
  /** True when the analysis had not finished in time: call run_checks to get it. */
  pending?: true;
  new_issues?: Issue[];
  resolved?: string[];
  open: { errors: number; warnings: number; info: number };
}

/**
 * Keeps the list of design issues current. After every change to the project it runs the
 * quick analyzers (rules, interference at the present pose) and publishes; then the slow
 * ones (joint travel) and publishes again. Every publication is compared with the one
 * before and logged — that log is what agents are told. Emits "change".
 *
 * An analyzer whose inputs did not change keeps its answer (Analyzer.depends): a PCB edit checks the copper and the
 * rules, not the interference of the legs. A run is a background job (brief 154): the window shows it, and a newer
 * change ends it.
 */
export class DiagnosticsService extends EventEmitter {
  state: DiagnosticsState = { rev: -1, pending: true, motionPending: false, issues: [], log: [] };
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private origin = 'load';
  private seq = 0;
  /** Results of the slow analyzers, kept until a newer run replaces them. */
  private slowIssues: Issue[] = [];
  private waiters: (() => void)[] = [];
  /** Log entries up to this id have been told to an agent. */
  private told = 0;
  private projectId: string;
  private sourceGeneration = 0;
  /** Each analyzer's last answer, under what it was worked out from. */
  private kept = new Map<string, { inputs: readonly unknown[]; issues: Issue[] }>();

  constructor(private store: ProjectStore, private quick: Analyzer[], private slow: Analyzer[] = [], private jobs = new Jobs()) {
    super();
    this.projectId = store.project.id;
    store.on('project', (origin: string) => this.schedule(origin));
    store.on('catalog', () => this.schedule('library'));
    this.schedule('load');
  }

  /** Something an analyzer's answer depends on, other than the project, has changed (what is shown): the design is looked at again. */
  recheck(origin: string): void {
    this.schedule(origin);
  }

  private schedule(origin: string): void {
    this.origin = origin;
    this.sourceGeneration++;
    if (this.projectId !== this.store.project.id) {
      this.projectId = this.store.project.id;
      this.slowIssues = [];
      this.kept.clear();
      this.told = this.seq;
      this.state = { rev: -1, pending: true, motionPending: this.slow.length > 0, issues: [], log: [] };
      this.emit('change');
    } else if (!this.state.pending) {
      this.state = { ...this.state, pending: true };
      this.emit('change');
    }
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), DEBOUNCE_MS);
    this.timer.unref?.();
  }

  private async run(): Promise<void> {
    if (this.running) return; // the run in flight notices that it is stale and starts over
    this.running = true;
    const { project, rev, lookup } = this.store;
    const origin = this.origin;
    const projectId = project.id;
    const generation = this.sourceGeneration;
    const changed = () => this.store.project.id !== projectId || this.store.rev !== rev || generation !== this.sourceGeneration;
    let isStale = changed;
    try {
      await this.jobs.run({ key: 'diagnostics', label: 'Checking the design' }, async (job) => {
        isStale = () => changed() || job.signal.aborted;
        const fresh = [...this.quick, ...this.slow].filter((analyzer) => !this.reusable(analyzer, project));
        let done = 0;
        const all = async (analyzers: Analyzer[]) => (await Promise.all(analyzers.map(async (analyzer) => {
          const kept = this.reusable(analyzer, project);
          if (kept) return kept;
          job.progress(done / fresh.length, analyzer.label ?? analyzer.id);
          const issues = await analyzer.analyze(project, lookup, isStale);
          if (!isStale() && analyzer.depends) this.kept.set(analyzer.id, { inputs: this.inputs(analyzer, project), issues });
          job.progress(++done / fresh.length);
          return issues;
        }))).flat();
        const quick = await all(this.quick);
        if (isStale()) return;
        this.publish(rev, origin, [...quick, ...this.slowIssues], this.slow.length > 0);
        if (!this.slow.length) return;
        const slow = await all(this.slow);
        if (isStale()) return;
        this.slowIssues = slow;
        this.publish(rev, origin, [...quick, ...slow], false);
      });
    } catch (e) {
      if (!isJobAbort(e)) console.error('[robot-studio] diagnostics failed:', e);
      if (!isStale()) this.publish(rev, origin, this.state.issues, false);
    } finally {
      this.running = false;
      if (isStale()) void this.run();
    }
  }

  private inputs(analyzer: Analyzer, project: Project): readonly unknown[] {
    // A module's definition is an input of every analyzer.
    return [...analyzer.depends!(project), this.store.catalogVersion];
  }

  /** The analyzer's last answer, when nothing it reads has changed since. */
  private reusable(analyzer: Analyzer, project: Project): Issue[] | undefined {
    const kept = analyzer.depends && this.kept.get(analyzer.id);
    if (!kept) return undefined;
    const now = this.inputs(analyzer, project);
    return now.length === kept.inputs.length && now.every((input, i) => input === kept.inputs[i]) ? kept.issues : undefined;
  }

  private publish(rev: number, origin: string, found: Issue[], motionPending: boolean): void {
    const issues = sortIssues(found);
    const change = diffIssues(this.state.issues, issues);
    const log = [...this.state.log];
    if (change.appeared.length || change.resolved.length) {
      log.push({ id: ++this.seq, time: new Date().toISOString(), rev, origin, ...change });
      if (log.length > LOG_KEPT) log.shift();
    }
    this.state = { rev, pending: false, motionPending, issues, log };
    this.emit('change');
    for (const done of this.waiters.splice(0)) done();
  }

  /**
   * Resolves true once the issues of the current project are known, false after `ms`.
   * With `motion`, also waits for the joint travel analysis.
   */
  settled(ms: number, motion = false): Promise<boolean> {
    const current = () => this.projectId === this.store.project.id && !this.state.pending && this.state.rev === this.store.rev && !(motion && this.state.motionPending);
    if (current()) return Promise.resolve(true);
    return new Promise((resolve) => {
      const onPublish = () => {
        if (!current()) return void this.waiters.push(onPublish);
        clearTimeout(timer);
        resolve(true);
      };
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== onPublish);
        resolve(false);
      }, ms);
      this.waiters.push(onPublish);
    });
  }

  /**
   * Everything that appeared or was resolved since an agent was last told — including
   * what a slow analysis found after its previous call returned. Each change is told once.
   */
  async feedback(ms = 2500): Promise<Feedback> {
    const settled = await this.settled(ms);
    const open = new Map(this.state.issues.map((i) => [issueKey(i), i]));
    const appeared = new Map<string, Issue>();
    const resolved = new Map<string, Issue>();
    for (const event of this.state.log) {
      if (event.id <= this.told) continue;
      for (const i of event.appeared) if (open.has(issueKey(i))) appeared.set(issueKey(i), open.get(issueKey(i))!);
      for (const i of event.resolved) if (!open.has(issueKey(i))) resolved.set(issueKey(i), i);
    }
    this.told = this.seq;
    // Something that came and went between two calls is not news.
    for (const key of resolved.keys()) if (appeared.has(key)) resolved.delete(key);
    return {
      ...(settled ? {} : { pending: true as const }),
      ...(appeared.size ? { new_issues: [...appeared.values()] } : {}),
      ...(resolved.size ? { resolved: [...resolved.values()].map((i) => i.message) } : {}),
      open: countIssues(this.state.issues),
    };
  }
}
