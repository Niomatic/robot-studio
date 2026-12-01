import { branchInput, changesInput, checkpointInput, diffInput, graphInput, historyInput, pushInput, remoteInput, remoteTestInput, revisionInput, versionTarget } from '../versioning/ProjectVersioning';
import type { McpContext, ToolRegistrar } from '../mcp';

export function registerVersionTools(tool: ToolRegistrar, ctx: McpContext): void {
  const versions = ctx.versions;
  if (!versions) return;

  tool('get_project_versions', {
    description: 'Get the current project ID and revision, whether local Git history is enabled, and up to 30 recent checkpoints of the whole robot.',
  }, () => versions.status());

  tool('enable_project_versions', {
    description: 'Enable local Git history for the current project using the project ID and revision from get_project_versions. Creates an empty history alongside the project files.',
    write: true,
    input: versionTarget,
  }, (args) => versions.initialize(args));

  tool('checkpoint_project', {
    description: 'Record the complete current robot project as a local Git checkpoint, with a one-line message. Use the project ID and revision from get_project_versions. Optionally pass the branch and head returned by get_project_git_changes as expected to protect a reviewed comparison. A repeat of the same project bytes returns the existing checkpoint.',
    write: true,
    input: checkpointInput,
  }, (args) => versions.commit(args));

  tool('get_project_git_changes', {
    description: 'List added, modified and deleted robot package files. Omit commit for working changes and their branch and base commit, or name a full commit ID to compare it with its parent. Set scope to "code" to see only the code folder. Each file names its area (mechanical, electronics, code, ai, library, project); set stats to true for added and deleted lines of text files. Get projectId and revision from get_project_versions.',
    input: changesInput,
  }, (args) => versions.changes(args));

  tool('get_project_git_history', {
    description: 'Page through Git history for the current branch, 30 commits at a time. Set scope to "code" for commits that touch the code folder.',
    input: historyInput,
  }, (args) => versions.history(args));

  tool('get_project_git_graph', {
    description: 'Page through the commit graph of every local branch and the linked remote branch, 100 commits at a time, children before parents. Each commit lists its parent IDs, so forks and merges can be followed. Branch heads and the remote commit are in get_project_versions.',
    input: graphInput,
  }, (args) => versions.graph(args));

  tool('get_project_git_diff', {
    description: 'Read the text patch or binary status of a changed robot package file. Omit commit for working changes. Set scope to "code" to restrict the comparison to the code folder.',
    input: diffInput,
  }, (args) => versions.diff(args));

  tool('link_project_git_remote', {
    description: 'Link this project to an existing HTTPS or SSH Git repository and a destination branch. Supply a URL without embedded credentials.',
    input: remoteInput, write: true, privateArgs: ['url'],
  }, (args) => versions.configure(args));

  tool('test_project_git_remote', {
    description: 'Check an HTTPS or SSH Git repository and report its branch, default branch and empty status. Set head to the current commit to check push access through a dry run. Git may ask the person to sign in. This does not link the repository or publish the project.',
    input: remoteTestInput, privateArgs: ['url'], openWorld: true,
  }, (args) => versions.testRemote(args));

  tool('push_project_git', {
    description: 'Publish the exact reviewed commit to the linked Git URL and branch. The person approves this destination and commit in Robot Studio. Working changes are excluded.',
    input: pushInput, write: true, privateArgs: ['url'], openWorld: true,
  }, (args) => versions.push(args, ({ url, branch, head }) => ctx.approvals.require(
    'git-push', 'Push robot project', `Publish commit ${head} to ${branch} at ${url}. This sends the committed robot design, code and project notes.`,
  )));

  tool('fetch_project_git', {
    description: 'Fetch the linked remote branch and report incoming commits and divergence.',
    input: versionTarget, write: true, openWorld: true,
  }, (args) => versions.fetch(args));

  tool('pull_project_git', {
    description: 'Fetch and fast-forward the current Git branch and robot design. Requires a clean working project; divergent history is refused.',
    input: versionTarget, write: true, openWorld: true,
  }, (args) => versions.pull(args, 'mcp'));

  tool('clone_robot_project_git', {
    description: 'Open an existing Robot Studio project on an HTTPS or SSH Git branch in its own local folder. Supply a URL without embedded credentials.',
    input: remoteInput, write: true, privateArgs: ['url'], openWorld: true,
  }, (args) => versions.clone(args, 'mcp'));

  tool('create_project_git_branch', {
    description: 'Create and select a new local branch from the current commit. Keeps working edits.',
    input: branchInput, write: true,
  }, (args) => versions.createBranch(args));

  tool('switch_project_git_branch', {
    description: 'Switch to a local Git branch and open its complete robot design. Requires a clean working project.',
    input: branchInput, write: true,
  }, (args) => versions.switchBranch(args, 'mcp'));

  tool('open_project_git_revision', {
    description: 'Validate and open a Git revision as a separate robot project, leaving the current project saved.',
    input: revisionInput, write: true,
  }, (args) => versions.openRevision(args, 'mcp'));
}
