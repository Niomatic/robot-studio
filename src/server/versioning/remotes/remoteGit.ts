import { execFile } from 'node:child_process';
import { dirname } from 'node:path';
import { promisify } from 'node:util';
import { runGitBytes } from '../GitRepository';

const run = promisify(execFile);
const EXEC_OPTIONS = { cwd: dirname(process.execPath), windowsHide: true, shell: false, maxBuffer: 256 * 1024, encoding: 'utf8' } as const;
const OPTIONS = [
  '--no-pager', '--no-replace-objects', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false',
  '-c', 'gc.auto=0', '-c', 'fetch.fsckObjects=true', '-c', 'http.followRedirects=false', '-c', 'http.sslVerify=true',
];
const PUSH = ['push', '--porcelain', '--no-verify', '--no-follow-tags', '--recurse-submodules=no'];
type RemoteAction = 'fetch' | 'push' | 'test' | 'test-push';

// Use Git's ordinary SSH agent and Git Credential Manager, without project-controlled credential commands or URL rewrites.
function environment(protocol: 'https' | 'ssh' | 'file') {
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_|GCM_TRACE)/i.test(name))),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_ALLOW_PROTOCOL: protocol,
    GIT_TERMINAL_PROMPT: '0',
    GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes',
    LC_ALL: 'C',
  };
}

function failure(error: unknown, action: RemoteAction) {
  const detail = error as { code?: string; killed?: boolean; stdout?: string; stderr?: string };
  const output = `${detail.stderr ?? ''}\n${detail.stdout ?? ''}`;
  if (detail.code === 'ENOENT') return 'Install Git to use a project remote.';
  if (detail.killed) return 'Git did not respond in time. Check the network or finish signing in, then try again.';
  if (/unknown option.*write-fetch-head/i.test(output)) return 'Update Git to version 2.29 or newer to fetch project versions.';
  if (/non-fast-forward|fetch first|remote contains work/i.test(output)) return 'The remote branch has commits this project does not have. Fetch the branch and review its changes before pushing.';
  if (/couldn.t find remote ref|remote ref does not exist/i.test(output)) return 'The remote branch does not exist. Check its name or push your first commit to create it.';
  if (/certificate|ssl certificate problem/i.test(output)) return 'Git could not verify the remote HTTPS certificate. Check its address and certificate trust.';
  if (/host key verification failed|remote host identification has changed/i.test(output)) return 'Git could not verify the SSH host key. Verify this host with OpenSSH before trying again.';
  if (/credential-manager.+not a git command|cannot run.+credential-manager|credential-manager.+command not found/i.test(output)) {
    return 'Git Credential Manager is unavailable. Install it with Git for Windows or connect with SSH.';
  }
  if (/user cancell?ed|authentication cancell?ed|sign-in cancell?ed/i.test(output)) return 'Git sign-in was canceled. Try the connection again when ready.';
  if (/authentication failed|permission denied|could not read username|repository not found|access denied|unauthorized|forbidden|401|403/i.test(output)) {
    return 'Git could not access the remote. Verify the repository URL and permissions, then sign in with Git Credential Manager or configure your SSH key.';
  }
  if (/protected branch|pre-receive hook declined|remote rejected/i.test(output)) return 'The remote rejected the push. Check its branch protection and repository rules.';
  if (action === 'test') return 'Git could not reach this repository. Check the clone URL, network, and repository permissions.';
  if (action === 'test-push') return 'Git could not verify push access. Check the remote branch and your write permission.';
  return action === 'push'
    ? 'Git could not push to the remote. Check the URL, network, and remote branch permissions.'
    : 'Git could not fetch from the remote. Check the URL, network, and remote branch permissions.';
}

async function runRemote(repo: string, action: RemoteAction, url: string, args: string[]): Promise<string> {
  const protocol = url.startsWith('https:') ? 'https' : url.startsWith('file:') ? 'file' : 'ssh';
  const authentication = protocol === 'https' && process.platform === 'win32'
    ? ['-c', 'credential.helper=manager', '-c', 'http.sslBackend=schannel']
    : [];
  try {
    const { stdout } = await run('git', [...OPTIONS, ...authentication, `--git-dir=${repo}`, ...args], {
      ...EXEC_OPTIONS, env: environment(protocol), timeout: 120_000,
      maxBuffer: action === 'test' ? 4 * 1024 * 1024 : EXEC_OPTIONS.maxBuffer,
    });
    return stdout;
  } catch (error) {
    // Git diagnostics can echo server-controlled text and authentication material.
    throw new Error(failure(error, action));
  }
}

export async function remoteCommand(repo: string, action: 'fetch' | 'push', url: string, refspec: string): Promise<void> {
  const args = action === 'push' ? PUSH : ['fetch', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head'];
  await runRemote(repo, action, url, [...args, '--', url, refspec]);
}

export function remoteRefs(repo: string, url: string): Promise<string> {
  return runRemote(repo, 'test', url, ['ls-remote', '--symref', '--quiet', '--', url, 'HEAD', 'refs/heads/*']);
}

export async function verifyRemotePush(repo: string, url: string, refspec: string): Promise<void> {
  await runRemote(repo, 'test-push', url, [...PUSH, '--dry-run', '--', url, refspec]);
}

export async function localCommand(repo: string, args: string[], allowMissing = false): Promise<string> {
  try {
    return (await runGitBytes(args, repo, 256 * 1024)).toString('utf8').trim();
  } catch (error) {
    if (allowMissing && (error as { code?: unknown }).code === 1) return '';
    throw new Error('Git could not read or update this project’s remote tracking history.');
  }
}
