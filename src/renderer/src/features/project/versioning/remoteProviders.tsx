import { Globe } from 'lucide-react';

export type GitTransport = 'https' | 'ssh';

export const GIT_PROVIDERS = [
  { id: 'github', name: 'GitHub', https: 'https://github.com/owner/robot.git', ssh: 'git@github.com:owner/robot.git' },
  { id: 'gitlab', name: 'GitLab', https: 'https://gitlab.com/group/robot.git', ssh: 'git@gitlab.com:group/robot.git' },
  { id: 'bitbucket', name: 'Bitbucket', https: 'https://bitbucket.org/workspace/robot.git', ssh: 'git@bitbucket.org:workspace/robot.git' },
  { id: 'azure', name: 'Azure Repos', https: 'https://dev.azure.com/organization/project/_git/robot', ssh: 'git@ssh.dev.azure.com:v3/organization/project/robot' },
  { id: 'other', name: 'Other Git', https: 'https://git.example.com/team/robot.git', ssh: 'git@git.example.com:team/robot.git' },
] as const;

type ProviderId = typeof GIT_PROVIDERS[number]['id'];

export function gitTransport(url: string): GitTransport | undefined {
  if (/^https:\/\//i.test(url)) return 'https';
  if (/^ssh:\/\//i.test(url) || /^[\w.-]+@(?:\[[\da-f:]+\]|[\w.-]+):/i.test(url)) return 'ssh';
  return undefined;
}

export function gitProvider(url: string) {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    host = (url.match(/^[\w.-]+@([^:]+):/)?.[1] ?? '').toLowerCase();
  }
  if (host === 'github.com' || host === 'ssh.github.com') return GIT_PROVIDERS[0];
  if (host === 'gitlab.com' || host === 'altssh.gitlab.com') return GIT_PROVIDERS[1];
  if (host === 'bitbucket.org' || host === 'altssh.bitbucket.org') return GIT_PROVIDERS[2];
  if (host === 'dev.azure.com' || host === 'ssh.dev.azure.com' || host.endsWith('.visualstudio.com')) return GIT_PROVIDERS[3];
  return GIT_PROVIDERS[4];
}

export function ProviderMark({ provider }: { provider: ProviderId }) {
  if (provider === 'other') return <Globe className="git-provider-mark" aria-hidden="true" />;
  return (
    <svg className="git-provider-mark" viewBox="0 0 24 24" aria-hidden="true">
      {provider === 'github' && <path fill="currentColor" d="M12 .75A11.25 11.25 0 0 0 8.44 22.67c.56.1.77-.25.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.5-1.3-1.25-1.64-1.25-1.64-1.02-.7.08-.69.08-.69 1.12.08 1.71 1.15 1.71 1.15 1 1.71 2.62 1.22 3.26.93.1-.73.39-1.22.71-1.5-2.5-.28-5.13-1.25-5.13-5.57 0-1.23.44-2.23 1.15-3.02-.11-.28-.5-1.42.11-2.96 0 0 .94-.3 3.1 1.15a10.83 10.83 0 0 1 5.65 0c2.15-1.45 3.1-1.15 3.1-1.15.61 1.54.22 2.68.1 2.96.72.79 1.15 1.8 1.15 3.02 0 4.33-2.63 5.28-5.15 5.56.4.35.76 1.03.76 2.08v3.11c0 .3.2.65.78.54A11.25 11.25 0 0 0 12 .75Z" />}
      {provider === 'gitlab' && <>
        <path fill="#e24329" d="m12 22 4.4-13.5H7.6L12 22Zm-4.4-13.5L5 1.8c-.1-.4-.7-.4-.8 0l-2.5 7 5.9-.3Zm14.7.3-2.5-7c-.1-.4-.7-.4-.8 0l-2.6 6.7 5.9.3Z" />
        <path fill="#fc6d26" d="m12 22-4.4-13.5L1.7 9 12 22Zm0 0 10.3-13-5.9-.5L12 22Z" />
        <path fill="#fca326" d="M1.7 9 .5 12.7c-.1.4 0 .9.4 1.2L12 22 1.7 9ZM12 22l11.1-8.1c.4-.3.5-.8.4-1.2L22.3 9 12 22Z" />
      </>}
      {provider === 'bitbucket' && <>
        <path fill="#438aff" d="M1 3h22l-2.8 17.2a1 1 0 0 1-1 .8H4.8a1 1 0 0 1-1-.8L1 3Zm7.4 6.5 1 5.8h5.2l1-5.8H8.4Z" />
        <path fill="#265bcc" d="M22 9.5h-6.4l-1 5.8H9.4l-4.6 5.7h14.4a1 1 0 0 0 1-.8L22 9.5Z" />
      </>}
      {provider === 'azure' && <>
        <path fill="#439df5" d="m3 6 8-5 5 6-3 1-2-3-6 3v8l6 3 4-4 4 2-8 6-8-5V6Z" />
        <path fill="#1971d3" d="m13 8 8-5v16l-4 3v-8l-8-2 4-4Z" />
      </>}
    </svg>
  );
}
