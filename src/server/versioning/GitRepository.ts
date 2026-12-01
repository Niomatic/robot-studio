import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { checkPath, MANIFEST_NAME } from '@core/package';
import { gitObjectId, listGitTree, packageTreePaths, type GitTreeEntry } from './changes/gitTree';

const exec = promisify(execFile);
const BRANCH = 'main';
const BRANCH_REF = 'refs/heads/';
const METADATA_DIR = '.robotstudio';
const REPO_CONFIG = '[core]\n\trepositoryformatversion = 0\n\tfilemode = false\n\tbare = true\n';
const HISTORY_LIMIT = 30;
const GRAPH_LIMIT = 100;
const TIMEOUT_MS = 60_000;
const COMMAND_OPTIONS = { cwd: dirname(process.execPath), windowsHide: true, shell: false };
const GIT_OPTIONS = ['--no-pager', '--no-replace-objects', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false'];

type Version = { id: string; summary: string; author: string; date: string };
type GraphVersion = Version & { parents: string[] };
type Identity = { name: string; email: string };
type Branch = { name: string; head: string };
type WorkingBranch = { branch: string; head: string | null };
type Status = { state: 'unavailable' | 'disabled' | 'ready'; branch?: string; head?: string; history: Version[]; branches?: Branch[] };

function gitEnvironment() {
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_ALLOW_PROTOCOL: '',
    GIT_TERMINAL_PROMPT: '0',
  };
}

async function git(args: string[], repo?: string): Promise<string> {
  const location = repo ? [`--git-dir=${repo}`] : [];
  const { stdout } = await exec('git', [...GIT_OPTIONS, ...location, ...args], {
    ...COMMAND_OPTIONS, env: gitEnvironment(), encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 256 * 1024,
  });
  return stdout.trim();
}

export async function runGitBytes(args: string[], repo: string, maxBuffer = 8 * 1024 * 1024, input?: string): Promise<Buffer> {
  const command = exec('git', [...GIT_OPTIONS, `--git-dir=${repo}`, ...args], {
    ...COMMAND_OPTIONS, env: gitEnvironment(), encoding: 'buffer', timeout: TIMEOUT_MS, maxBuffer,
  });
  if (input !== undefined) {
    command.child.stdin?.on('error', () => undefined);
    command.child.stdin?.end(input);
  }
  return (await command).stdout;
}

async function commitIdentity(): Promise<Identity> {
  const env: NodeJS.ProcessEnv = gitEnvironment();
  delete env.GIT_CONFIG_GLOBAL;
  const read = async (key: string) => {
    const result = await exec('git', ['config', '--global', '--no-includes', '--get', key], {
      ...COMMAND_OPTIONS, env, encoding: 'utf8', timeout: 3000, maxBuffer: 4096,
    }).catch(() => undefined);
    return result?.stdout.trim() ?? '';
  };
  const [name, email] = await Promise.all([read('user.name'), read('user.email')]);
  return name && /^[^<>\u0000-\u001f\u007f]+$/.test(name) && /^[^<>\s]+@[^<>\s]+$/.test(email)
    ? { name, email } : { name: 'Robot Studio', email: 'robot-studio@localhost' };
}

async function branches(repo: string): Promise<Branch[]> {
  const output = await git(['for-each-ref', '--format=%(refname:strip=2)%00%(objectname)', BRANCH_REF], repo);
  return output ? output.split(/\r?\n/).map((line) => {
    const [name, head] = line.split('\0');
    return { name, head };
  }) : [];
}

async function activeBranch(repo: string): Promise<string> {
  const ref = await git(['symbolic-ref', 'HEAD'], repo);
  if (!ref.startsWith(BRANCH_REF)) throw new Error('The project Git history has an invalid current branch.');
  return ref.slice(BRANCH_REF.length);
}

async function branchRef(repo: string, branch: string): Promise<string> {
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/.test(branch)) throw new Error('Enter a valid Git branch name.');
  await git(['check-ref-format', '--branch', branch], repo).catch(() => { throw new Error('Enter a valid Git branch name.'); });
  const segments = branch.split('/');
  let dir = join(repo, 'refs', 'heads');
  for (const segment of segments.slice(0, -1)) {
    dir = join(dir, segment);
    await directory(dir);
  }
  const existing = await inspect(join(dir, segments.at(-1)!));
  if (existing && !existing.isFile()) throw new Error('The version history contains an invalid Git reference.');
  return BRANCH_REF + branch;
}

async function inspect(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/** Real directories keep repository metadata separate from the project's live files. */
async function directory(path: string): Promise<boolean> {
  const info = await inspect(path);
  if (info && !info.isDirectory()) throw new Error('Version history requires a regular directory.');
  return info !== null;
}

async function repositoryLocation(folder: string): Promise<string | null> {
  let canonical: string;
  try {
    canonical = await realpath(folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  if (!await directory(canonical)) return null;
  return join(canonical, METADATA_DIR, 'versions.git');
}

async function existingRepository(repo: string): Promise<boolean> {
  if (!await directory(dirname(repo)) || !await directory(repo)) return false;
  const config = join(repo, 'config');
  const info = await inspect(config);
  if (!info?.isFile() || info.size !== Buffer.byteLength(REPO_CONFIG) || await readFile(config, 'utf8') !== REPO_CONFIG) {
    throw new Error('The version history is missing its Robot Studio Git configuration.');
  }
  // Git directory pointers can otherwise redirect access outside this package.
  for (const path of ['commondir', 'objects/info/alternates', 'objects/info/http-alternates']) {
    if (await inspect(join(repo, path))) throw new Error('The version history points outside its repository.');
  }
  for (const path of ['objects', 'objects/info', 'objects/pack', 'refs', 'refs/heads', 'refs/robot-studio']) {
    await directory(join(repo, path));
  }
  for (const path of ['HEAD', 'packed-refs']) {
    const entry = await inspect(join(repo, path));
    if (entry && !entry.isFile()) throw new Error('The version history contains an invalid Git reference.');
  }
  return true;
}

function validateSnapshot(files: ReadonlyMap<string, Uint8Array>) {
  if (!files.has(MANIFEST_NAME)) throw new Error('A version requires the project manifest.');
  const names = new Set<string>();
  for (const file of files.keys()) {
    const name = checkPath(file).toLowerCase();
    const segments = name.split('/');
    if (names.has(name) || segments[0] === METADATA_DIR || segments.includes('.git')) {
      throw new Error('The version contains a duplicate or reserved project path.');
    }
    names.add(name);
  }
  for (const name of names) {
    for (let parent = name.lastIndexOf('/'); parent !== -1; parent = name.lastIndexOf('/', parent - 1)) {
      if (names.has(name.slice(0, parent))) throw new Error('A project path is both a file and a folder.');
    }
  }
}

/** Inline blobs preserve firmware and imported assets byte for byte and bypass checkout filters. */
function* snapshotInput(ref: string, files: ReadonlyMap<string, Uint8Array>, message: string, tree: Map<string, GitTreeEntry>, removed: string[], { name, email }: Identity, parent?: string) {
  yield `commit ${ref}\ncommitter ${name} <${email}> ${Math.floor(Date.now() / 1000)} +0000\ndata ${Buffer.byteLength(message)}\n${message}\n`;
  if (parent) yield `from ${parent}\n`;
  for (const path of removed) yield `D "${checkPath(path)}"\n`;
  for (const [path, bytes] of files) {
    const mode = tree.get(path)?.mode === '100755' ? '100755' : '100644';
    yield `M ${mode} inline "${path}"\ndata ${bytes.byteLength}\n`;
    yield Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    yield '\n';
  }
  yield '\ndone\n';
}

async function importSnapshot(repo: string, input: Iterable<string | Buffer>) {
  const child = spawn('git', [...GIT_OPTIONS, `--git-dir=${repo}`, 'fast-import', '--quiet', '--done'], {
    ...COMMAND_OPTIONS, env: gitEnvironment(), stdio: ['pipe', 'ignore', 'pipe'],
  });
  const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
  let errorOutput = '';
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    if (errorOutput.length < 16_384) errorOutput += chunk.slice(0, 16_384 - errorOutput.length);
  });
  const exited = new Promise<void>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(errorOutput.trim() || 'Git could not write the version.'));
    });
  });
  try {
    const [result, written] = await Promise.allSettled([
      exited, pipeline(Readable.from(input, { objectMode: false }), child.stdin),
    ]);
    if (result.status === 'rejected') throw result.reason;
    if (written.status === 'rejected') throw written.reason;
  } finally {
    clearTimeout(timer);
  }
}

/** Project history is a standard bare Git repository, independent of any surrounding worktree. */
export class GitRepository {
  private availability?: Promise<boolean>;

  private available() {
    this.availability ??= git(['--version']).then(() => true, () => false);
    return this.availability;
  }

  async status(folder: string): Promise<Status> {
    if (!await this.available()) return { state: 'unavailable', history: [] };
    const repo = await repositoryLocation(folder);
    if (!repo || !await existingRepository(repo)) return { state: 'disabled', history: [] };
    const [branch, all] = await Promise.all([activeBranch(repo), branches(repo)]);
    const head = all.find((entry) => entry.name === branch)?.head;
    if (!head) return { state: 'ready', branch, history: [], branches: all };
    const { history } = await this.history(repo, head, 0);
    return { state: 'ready', branch, head, history, branches: all };
  }

  async currentBranch(repo: string): Promise<WorkingBranch> {
    const [branch, all] = await Promise.all([activeBranch(repo), branches(repo)]);
    return { branch, head: all.find((entry) => entry.name === branch)?.head ?? null };
  }

  async history(repo: string, head: string | undefined, offset: number, directory?: string): Promise<{ history: Version[]; more: boolean }> {
    if (!head) return { history: [], more: false };
    const fields = (await runGitBytes([
      'log', '-z', `--skip=${offset}`, `--max-count=${HISTORY_LIMIT + 1}`, '--format=%H%x00%s%x00%an%x00%aI', head,
      '--', ...(directory ? [directory] : []),
    ], repo, 256 * 1024)).toString('utf8').split('\0');
    const history: Version[] = [];
    for (let i = 0; i + 3 < fields.length; i += 4) {
      const [id, summary, author, date] = fields.slice(i, i + 4);
      history.push({ id, summary, author, date });
    }
    return { history: history.slice(0, HISTORY_LIMIT), more: history.length > HISTORY_LIMIT };
  }

  /** Every local branch and the given tips (the remote's branch), newest first with children before parents, a page at a time. */
  async graph(repo: string, tips: readonly string[], offset: number): Promise<{ commits: GraphVersion[]; more: boolean }> {
    const heads = [...new Set([...(await branches(repo)).map(({ head }) => head), ...tips])].map(gitObjectId);
    if (!heads.length) return { commits: [], more: false };
    const fields = (await runGitBytes([
      'log', '-z', '--date-order', `--skip=${offset}`, `--max-count=${GRAPH_LIMIT + 1}`, '--format=%H%x00%P%x00%s%x00%an%x00%aI', ...heads, '--',
    ], repo, 1024 * 1024)).toString('utf8').split('\0');
    const commits: GraphVersion[] = [];
    for (let i = 0; i + 4 < fields.length; i += 5) {
      const [id, parents, summary, author, date] = fields.slice(i, i + 5);
      commits.push({ id, parents: parents ? parents.split(' ') : [], summary, author, date });
    }
    return { commits: commits.slice(0, GRAPH_LIMIT), more: commits.length > GRAPH_LIMIT };
  }

  async requireRepository(folder: string): Promise<string> {
    const repo = await repositoryLocation(folder);
    if (!repo || !await existingRepository(repo)) throw new Error('Enable Git for this project first.');
    return repo;
  }

  async head(repo: string): Promise<string | undefined> {
    try {
      return await git(['rev-parse', '--quiet', '--verify', 'HEAD^{commit}'], repo);
    } catch (error) {
      if ((error as { code?: unknown }).code !== 1) throw error;
      return undefined;
    }
  }

  async pointBranch(repo: string, branch: string, head: string, previous = ''): Promise<void> {
    await git(['update-ref', '--no-deref', await branchRef(repo, branch), head, previous], repo);
  }

  async createBranch(repo: string, branch: string, head: string): Promise<void> {
    await this.pointBranch(repo, branch, head).catch((error) => {
      if ((error as { stderr?: string }).stderr?.includes('reference already exists')) throw new Error('That branch already exists.');
      throw error;
    });
  }

  async selectBranch(repo: string, branch: string): Promise<void> {
    await git(['symbolic-ref', 'HEAD', await branchRef(repo, branch)], repo);
  }

  async initialize(folder: string): Promise<void> {
    if (!await this.available()) throw new Error('Install Git to enable project version history.');
    const repo = await repositoryLocation(folder);
    if (!repo) throw new Error('Save the project before enabling version history.');
    if (await existingRepository(repo)) return;
    const parent = dirname(repo);
    try {
      await mkdir(parent);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    await directory(parent);
    const temporary = await mkdtemp(join(parent, '.versions-'));
    try {
      await git(['init', '--bare', '--template=', `--initial-branch=${BRANCH}`, temporary]);
      await writeFile(join(temporary, 'config'), REPO_CONFIG);
      try {
        await rename(temporary, repo);
      } catch (error) {
        if (!await existingRepository(repo)) throw error;
      }
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }

  async commit(folder: string, files: ReadonlyMap<string, Uint8Array>, message: string, expected?: WorkingBranch): Promise<{ id: string; created: boolean }> {
    if (!await this.available()) throw new Error('Install Git to create a project version.');
    const repo = await repositoryLocation(folder);
    if (!repo || !await existingRepository(repo)) throw new Error('Enable version history before creating a version.');
    if (!message.trim() || message.length > 240 || /[\x00-\x1f\x7f]/.test(message)) {
      throw new Error('A version message must be a single line of up to 240 characters.');
    }
    validateSnapshot(files);
    const { branch, head: previousHead } = await this.currentBranch(repo);
    if (expected && (expected.branch !== branch || expected.head !== previousHead)) {
      throw new Error('The Git branch or commit changed. Review the working changes again.');
    }
    const ref = await branchRef(repo, branch);
    const head = previousHead ?? '';
    const tree = await listGitTree(repo, head || undefined);
    const owned = head ? await packageTreePaths(repo, head, tree) : new Set<string>();
    const removed = [...owned].filter((path) => tree.has(path) && !files.has(path));
    const names = [...files.keys()].map((path) => path.toLowerCase());
    for (const foreign of tree.keys()) {
      if (owned.has(foreign)) continue;
      const existing = foreign.toLowerCase();
      if (names.some((next) => next === existing || next.startsWith(existing + '/') || existing.startsWith(next + '/'))) {
        throw new Error(`The project file tree conflicts with the Git-only path "${foreign}". Rename that file before committing.`);
      }
    }
    const scratch = `refs/robot-studio/${randomUUID()}`;
    try {
      const identity = await commitIdentity();
      await importSnapshot(repo, snapshotInput(scratch, files, message.trim(), tree, removed, identity, head));
      const id = await git(['rev-parse', '--verify', scratch], repo);
      if (expected && await activeBranch(repo) !== branch) throw new Error('The Git branch changed. Review the working changes again.');
      if (head) {
        const trees = await git(['rev-parse', `${head}^{tree}`, `${id}^{tree}`], repo);
        const [previous, next] = trees.split('\n');
        if (previous.trimEnd() === next) {
          await git(['update-ref', '--no-deref', ref, head, head], repo);
          return { id: head, created: false };
        }
      }
      await git(['update-ref', '--no-deref', ref, id, head], repo);
      return { id, created: true };
    } finally {
      await git(['update-ref', '-d', scratch], repo).catch(() => undefined);
    }
  }
}
