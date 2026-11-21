export interface RemoteTarget {
  url: string;
  branch: string;
}

const SAFE_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const SSH_HOST = /^(?:[A-Za-z0-9][A-Za-z0-9.-]*|\[[0-9a-fA-F:]+\])$/;
const SCP_URL = /^([A-Za-z0-9_][A-Za-z0-9_.-]*)@([^/]+):([A-Za-z0-9_./~][A-Za-z0-9_./~+-]*)$/;
const SSH_PATH = /^\/[A-Za-z0-9_./~+-]+$/;

/** Match normal Git ref names without accepting shorthand for local refs or refspecs. */
function checkBranch(value: string): string {
  const branch = value.trim();
  if (branch.length > 160 || branch === 'HEAD' || branch.includes('..') || branch.endsWith('.') ||
      !branch.split('/').every((part) => SAFE_NAME.test(part) && !part.endsWith('.lock'))) {
    throw new Error('Enter a valid remote branch name, such as main or team/design.');
  }
  return branch;
}

function remoteUrl(value: string, localFixture: boolean): string {
  const address = value.trim();
  if (address.length <= 2048 && !/[\s\\?#\u0000-\u001f\u007f]/u.test(address)) {
    const scp = SCP_URL.exec(address);
    if (scp && SSH_HOST.test(scp[2])) return address;
    let url: URL | undefined;
    try { url = new URL(address); } catch { /* also accept SCP syntax above */ }
    if (url && !url.password && !url.search && !url.hash && url.pathname.length > 1) {
      // Azure copies the organization name before @ as well as in the path. It is public in the canonical URL.
      if (url.protocol === 'https:' && url.hostname === 'dev.azure.com' && !url.port && url.pathname.includes('/_git/') &&
        SAFE_NAME.test(url.username) && url.username.toLowerCase() === url.pathname.split('/')[1]?.toLowerCase()) url.username = '';
      if (url.protocol === 'https:' && url.hostname && !url.username) return url.href;
      if (url.protocol === 'ssh:' && SSH_HOST.test(url.hostname) && (!url.username || SAFE_NAME.test(url.username)) && SSH_PATH.test(url.pathname)) return url.href;
      if (localFixture && url.protocol === 'file:' && !url.hostname && !url.username) return url.href;
    }
  }
  throw new Error('Enter a Git HTTPS or SSH repository URL without a password, token, query, or fragment.');
}

export function checkRemoteTarget(target: RemoteTarget, localFixture = false): RemoteTarget {
  return { url: remoteUrl(target.url, localFixture), branch: checkBranch(target.branch) };
}
