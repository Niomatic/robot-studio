import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { AI_MODEL_ID, AI_MODEL_ID_RULE, MAX_AI_BYTES, MAX_AI_MODEL_FILES, bytesText, mainFile, modelBytes, modelFileName, projectModels, taskOfPipeline } from '@core/ai/models';
import type { AiTask } from '@core/ai/types';
import type { Jobs } from '../jobs/Jobs';
import type { ProjectStore } from '../store';
import type { ModelService } from './ModelService';

/** A model of a hub, as a search lists it. */
export interface HubHit {
  repo: string;
  /** What the hub says it is for ("object-detection", "robotics"). */
  pipeline?: string;
  task: AiTask;
  library?: string;
  tags?: string[];
  downloads?: number;
  likes?: number;
  updated?: string;
  /** Its publisher asks for an account's agreement before its files are given. */
  gated: boolean;
}

export interface HubFile {
  path: string;
  bytes: number;
  sha256?: string;
}

/** One model of a hub: what it is, the exact revision, and its files. */
export interface HubRepo extends HubHit {
  revision: string;
  license?: string;
  description?: string;
  tags: string[];
  files: HubFile[];
  /** The files a model is usually used with: the model itself and the small files that say how to load it. */
  suggested: string[];
  url: string;
}

export interface HubOptions {
  /** Where the hub answers; another address only for the tests' stand-in. */
  base?: string;
}

const HUB = 'https://huggingface.co';
const SEARCH_FIELDS = ['pipeline_tag', 'library_name', 'tags', 'downloads', 'likes', 'lastModified', 'gated'];
const TIMEOUT_MS = 20_000;
const MAX_JSON = 16 * 1024 * 1024;
// A segment starts with a letter or digit: never "." or "..", which would climb out of the hub's own paths.
const REPO = /^[A-Za-z0-9][\w.-]*(\/[A-Za-z0-9][\w.-]*)?$/;
const SMALL = 10 * 1024 * 1024;

/** A host Hugging Face serves from: itself and its file stores. */
const ofTheHub = (host: string): boolean => host === 'huggingface.co' || host.endsWith('.huggingface.co') || host.endsWith('.hf.co');

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

/**
 * Models from a hub (brief 220): Hugging Face, searched and read through its public API, a model's files downloaded
 * into the project and checked against the hub's own checksums. Public models only — no account, no token.
 */
export class ModelHub {
  private base: URL;

  constructor(private store: ProjectStore, private models: ModelService, private jobs: Jobs, options: HubOptions = {}) {
    this.base = new URL(options.base ?? HUB);
  }

  /** An address is asked only of the hub: https, on its hosts — the tests' stand-in on this computer excepted. */
  private allowed(url: URL): boolean {
    if (url.host === this.base.host && url.protocol === this.base.protocol) return true;
    return url.protocol === 'https:' && this.base.href.startsWith(HUB) && ofTheHub(url.hostname);
  }

  /** Asks the hub, following its redirects by hand: each hop has to stay with the hub. */
  private async ask(path: string, accept: string, signal?: AbortSignal): Promise<Response> {
    let url = new URL(path, this.base);
    for (let hop = 0; hop < 6; hop++) {
      if (!this.allowed(url)) throw new Error(`The hub sent the request on to ${url.host}, which is not one of its own hosts.`);
      let response: Response;
      try {
        response = await fetch(url, { redirect: 'manual', signal: signal ?? AbortSignal.timeout(TIMEOUT_MS), headers: { accept, 'user-agent': 'robot-studio' } });
      } catch (e) {
        if (signal?.aborted) throw e;
        throw new Error(`${url.host} could not be reached (${(e as Error).name === 'TimeoutError' ? 'no answer in time' : (e as Error).message}).`);
      }
      const next = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
      if (!next) return response;
      await response.body?.cancel();
      url = new URL(next, url);
    }
    throw new Error('The hub sent the request round in circles.');
  }

  private async json(path: string, what: string): Promise<unknown> {
    const response = await this.ask(path, 'application/json');
    if (response.status === 401 || response.status === 403) throw new Error(`${what} is private or gated: its publisher asks for an account's agreement, and Robot Studio signs in to no account. Download it yourself and bring its files in from this computer.`);
    if (response.status === 404) throw new Error(`${what} was not found on Hugging Face.`);
    if (!response.ok) throw new Error(`Hugging Face answered ${response.status} for ${what}.`);
    const text = await response.text();
    if (text.length > MAX_JSON) throw new Error(`Hugging Face's answer for ${what} is too large to read.`);
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`Hugging Face's answer for ${what} is not JSON.`);
    }
  }

  private hit(raw: Record<string, unknown>): HubHit {
    const pipeline = typeof raw.pipeline_tag === 'string' ? raw.pipeline_tag : undefined;
    const library = typeof raw.library_name === 'string' ? raw.library_name.trim().slice(0, 80) : undefined;
    const tags = (Array.isArray(raw.tags) ? raw.tags : []).filter((t): t is string => typeof t === 'string').slice(0, 60);
    return {
      repo: String(raw.id ?? raw.modelId ?? ''),
      ...(pipeline ? { pipeline } : {}),
      task: taskOfPipeline(pipeline),
      ...(library ? { library } : {}),
      ...(tags.length ? { tags } : {}),
      ...(typeof raw.downloads === 'number' ? { downloads: raw.downloads } : {}),
      ...(typeof raw.likes === 'number' ? { likes: raw.likes } : {}),
      ...(typeof raw.lastModified === 'string' ? { updated: raw.lastModified } : {}),
      gated: !!raw.gated && raw.gated !== 'false',
    };
  }

  /** Matches model IDs, the most downloaded first. Omit the query to browse by popularity. */
  async search(query?: string, pipeline?: string, limit = 20): Promise<HubHit[]> {
    const words = String(query ?? '').trim().slice(0, 120);
    if (query !== undefined && !words && !pipeline) throw new Error('Say what to look for: a name, a task or a publisher.');
    if (pipeline !== undefined && !/^[a-z0-9-]{2,60}$/.test(pipeline)) throw new Error('pipeline is a task as the hub names it, e.g. "object-detection", "robotics", "depth-estimation".');
    const count = Number.isFinite(limit) ? Math.min(50, Math.max(1, Math.round(limit))) : 20;
    const params = new URLSearchParams({ limit: String(count), sort: 'downloads', direction: '-1' });
    if (words) params.set('search', words);
    if (pipeline) params.set('pipeline_tag', pipeline);
    for (const field of SEARCH_FIELDS) params.append('expand', field);
    const found = await this.json(`/api/models?${params}`, 'The search');
    if (!Array.isArray(found)) throw new Error('Hugging Face answered the search with something that is not a list.');
    return found.filter((m): m is Record<string, unknown> => !!m && typeof m === 'object').map((m) => this.hit(m)).filter((m) => REPO.test(m.repo)).slice(0, count);
  }

  /** One model: its exact revision and its files with their sizes. */
  async repo(name: string): Promise<HubRepo> {
    const repo = String(name ?? '').trim().replace(/^https:\/\/huggingface\.co\//, '').replace(/\/+$/, '');
    if (!REPO.test(repo)) throw new Error(`"${name}" is not a model of Hugging Face: give it as "publisher/name".`);
    const raw = (await this.json(`/api/models/${repo}?blobs=true`, repo)) as Record<string, unknown>;
    const files: HubFile[] = (Array.isArray(raw.siblings) ? raw.siblings : []).flatMap((s: Record<string, unknown>) => {
      const lfs = s?.lfs as { sha256?: unknown; size?: unknown } | undefined;
      const bytes = typeof s?.size === 'number' ? s.size : typeof lfs?.size === 'number' ? lfs.size : -1;
      if (typeof s?.rfilename !== 'string' || bytes < 0) return [];
      return [{ path: s.rfilename, bytes, ...(typeof lfs?.sha256 === 'string' && /^[0-9a-f]{64}$/.test(lfs.sha256) ? { sha256: lfs.sha256 } : {}) }];
    });
    const hit = this.hit({ ...raw, id: raw.id ?? repo });
    const tags = hit.tags ?? [];
    const card = raw.cardData as { license?: unknown; description?: unknown } | undefined;
    const license = typeof card?.license === 'string' ? card.license : tags.find((t) => t.startsWith('license:'))?.slice(8);
    const description = typeof card?.description === 'string' ? card.description.trim().replace(/\s+/g, ' ').slice(0, 280) : undefined;
    const main = mainFile(files);
    const folder = main ? main.path.slice(0, Math.max(0, main.path.lastIndexOf('/'))) : '';
    const beside = (path: string) => { const at = path.slice(0, Math.max(0, path.lastIndexOf('/'))); return at === '' || at === folder; };
    const suggested = main
      ? files.filter((f) => f.path === main.path || f.path === `${main.path}_data` || f.path === `${main.path}.data` || (beside(f.path) && f.bytes <= SMALL && /\.(json|ya?ml|txt)$/i.test(f.path) && !/^readme/i.test(f.path))).map((f) => f.path).slice(0, MAX_AI_MODEL_FILES)
      : [];
    return { ...hit, revision: typeof raw.sha === 'string' ? raw.sha : 'main', ...(license ? { license: license.slice(0, 80) } : {}), ...(description ? { description } : {}), tags, files, suggested, url: `${HUB}/${repo}` };
  }

  /**
   * Downloads files of a model into the project and records it: a background job, each file checked against the
   * size the hub states and, where it gives one, its SHA-256. Nothing is recorded unless every file arrived whole.
   */
  async download(input: { repo: string; revision?: string; files?: string[]; id?: string; name?: string; task?: AiTask; runsOn?: string | null }, origin: string): Promise<Record<string, unknown>> {
    const project = this.store.project.id;
    const folder = this.store.folderPath;
    const current = () => this.store.project.id === project && this.store.folderPath === folder;
    const info = await this.repo(input.repo);
    if (!current()) throw new Error('Another project was opened while checking the model. Review the model again.');
    if (input.revision !== undefined && info.revision !== input.revision) throw new Error('The model changed on Hugging Face. Review its files again before downloading.');
    if (info.gated) throw new Error(`${info.repo} is gated: its publisher asks for an account's agreement, and Robot Studio signs in to no account. Download it yourself and bring its files in from this computer.`);
    const wanted = input.files?.length ? input.files : info.suggested;
    if (!wanted.length) throw new Error(`${info.repo} has no file Robot Studio takes for a model. Name the files to take; it has: ${info.files.slice(0, 30).map((f) => f.path).join(', ')}.`);
    if (wanted.length > MAX_AI_MODEL_FILES) throw new Error(`A model has at most ${MAX_AI_MODEL_FILES} files.`);
    const chosen = wanted.map((path) => {
      const file = info.files.find((f) => f.path === path);
      if (!file) throw new Error(`${info.repo} has no file "${path}".`);
      modelFileName(path);
      return file;
    });
    const short = info.repo.slice(info.repo.lastIndexOf('/') + 1);
    const id = input.id ?? (slug(short) || 'model');
    if (!AI_MODEL_ID.test(id)) throw new Error(AI_MODEL_ID_RULE);
    const existing = this.store.project.aiModels?.find((m) => m.id === id);
    if (existing && !(existing.origin.kind === 'hub' && existing.origin.repo === info.repo)) throw new Error(`The project already has a model "${id}" (${existing.name}), which is not ${info.repo}. Give this one another id.`);
    const total = chosen.reduce((sum, f) => sum + f.bytes, 0);
    const others = projectModels(this.store.project).reduce((sum, m) => sum + (m.id === id ? 0 : modelBytes(m)), 0);
    if (total + others > MAX_AI_BYTES) throw new Error(`These files are ${bytesText(total)}; with the models the project has that is more than the ${bytesText(MAX_AI_BYTES)} its models may be together (a project is exported as one file). Take a smaller variant of the model — a quantised one — or fewer files.`);

    const dir = this.models.dir(id);
    return this.jobs.run({ key: `ai.download:${id}`, label: `Downloading ${info.repo}`, place: 'ai', cancellable: true, mode: 'queue' }, async (job) => {
      if (!current()) throw new Error('Another project was opened before the model download began.');
      const hashes = new Map<string, string>();
      const written: string[] = [];
      let done = 0;
      try {
        for (const file of chosen) {
          job.check();
          const target = join(dir, file.path);
          const response = await this.ask(`/${info.repo}/resolve/${info.revision}/${file.path.split('/').map(encodeURIComponent).join('/')}`, '*/*', job.signal);
          if (!response.ok || !response.body) throw new Error(`Hugging Face answered ${response.status} for ${file.path}.`);
          mkdirSync(dirname(target), { recursive: true });
          const hash = createHash('sha256');
          let got = 0;
          const count = new Transform({
            transform: (chunk: Buffer, _encoding, next) => {
              got += chunk.length;
              if (got > file.bytes) return next(new Error(`${file.path} is larger than the ${bytesText(file.bytes)} the hub states.`));
              hash.update(chunk);
              job.progress(total ? (done + got) / total : null, `${file.path} · ${bytesText(done + got)} of ${bytesText(total)}`);
              next(null, chunk);
            },
          });
          written.push(`${target}.part`);
          await pipeline(Readable.fromWeb(response.body as never), count, createWriteStream(`${target}.part`), { signal: job.signal });
          if (got !== file.bytes) throw new Error(`${file.path} arrived as ${bytesText(got)}, not the ${bytesText(file.bytes)} the hub states.`);
          const sha = hash.digest('hex');
          if (file.sha256 && sha !== file.sha256) throw new Error(`${file.path} does not have the checksum the hub states: it was damaged or changed on the way.`);
          renameSync(`${target}.part`, target);
          written[written.length - 1] = target;
          hashes.set(file.path, sha);
          done += got;
        }
        job.check();
        if (!current()) throw new Error('Another project was opened while the model was downloading.');
        job.progress(1, 'Reading the model');
        const task = input.task ?? (existing ? undefined : info.task);
        return await this.models.adopt(id, { name: input.name ?? existing?.name ?? short, ...(task ? { task } : {}), ...(info.license ? { license: info.license } : {}), origin: { kind: 'hub', hub: 'huggingface', repo: info.repo, revision: info.revision }, ...(input.runsOn !== undefined ? { runsOn: input.runsOn } : {}) }, chosen.map((f) => f.path), hashes, origin);
      } catch (error) {
        // Nothing half-arrived is left behind; a file that was there before this download is not among `written`.
        for (const path of written) if (existsSync(path) && (path.endsWith('.part') || !existing)) rmSync(path, { force: true });
        throw error;
      }
    });
  }
}
