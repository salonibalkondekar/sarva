// Everyday git, by what you want to do. Placeholders in <angle brackets> are filled in by the page.

export interface GitCmd {
  task: string;
  cmd: string;
  note?: string;
  /** Can lose work or rewrite shared history. */
  risky?: boolean;
  /** Extra search words. */
  also?: string;
}

export interface GitGroup {
  id: string;
  name: string;
  cmds: GitCmd[];
}

export const PLACEHOLDERS = [
  { key: 'branch', label: 'Branch', start: 'feature/login' },
  { key: 'remote', label: 'Remote', start: 'origin' },
  { key: 'file', label: 'File', start: 'src/app.ts' },
  { key: 'commit', label: 'Commit', start: 'a1b2c3d' },
] as const;
export type Holder = (typeof PLACEHOLDERS)[number]['key'];

export const GIT_GROUPS: GitGroup[] = [
  {
    id: 'setup',
    name: 'Set up',
    cmds: [
      { task: 'Set the name on your commits', cmd: 'git config --global user.name "Your Name"', also: 'identity author' },
      { task: 'Set the email on your commits', cmd: 'git config --global user.email "you@example.com"', also: 'identity author' },
      { task: 'Call the first branch main in new repos', cmd: 'git config --global init.defaultBranch main' },
      { task: 'See every setting and where it comes from', cmd: 'git config --list --show-origin' },
      { task: 'Make a short alias, e.g. git st', cmd: 'git config --global alias.st "status -sb"' },
      { task: 'Pull by rebasing instead of merging', cmd: 'git config --global pull.rebase true' },
      { task: 'Push new branches without -u', cmd: 'git config --global push.autoSetupRemote true' },
    ],
  },
  {
    id: 'start',
    name: 'Start',
    cmds: [
      { task: 'Turn this folder into a repo', cmd: 'git init', also: 'new create' },
      { task: 'Copy a repo to your computer', cmd: 'git clone <url>', also: 'download' },
      { task: 'Clone only the latest snapshot (fast)', cmd: 'git clone --depth 1 <url>', also: 'shallow' },
      { task: 'Clone one branch only', cmd: 'git clone --branch <branch> --single-branch <url>' },
      { task: 'Clone with its submodules', cmd: 'git clone --recurse-submodules <url>' },
    ],
  },
  {
    id: 'save',
    name: 'Save work',
    cmds: [
      { task: 'See what changed and what’s staged', cmd: 'git status -sb' },
      { task: 'Stage one file', cmd: 'git add <file>', also: 'add' },
      { task: 'Stage everything, including deletions', cmd: 'git add -A' },
      { task: 'Pick which parts of files to stage', cmd: 'git add -p', also: 'patch hunks interactive' },
      { task: 'Commit what’s staged', cmd: 'git commit -m "Describe the change"' },
      { task: 'Stage tracked files and commit in one go', cmd: 'git commit -am "Describe the change"' },
      { task: 'Add to the last commit or fix its message', cmd: 'git commit --amend', note: 'Rewrites the last commit. Fine until it’s pushed.', risky: true },
      { task: 'Add staged files to the last commit, same message', cmd: 'git commit --amend --no-edit', risky: true },
      { task: 'Commit with no changes (e.g. to trigger CI)', cmd: 'git commit --allow-empty -m "Trigger build"' },
      { task: 'Rename or move a file', cmd: 'git mv <file> <new-path>' },
      { task: 'Stop tracking a file but keep it on disk', cmd: 'git rm --cached <file>', also: 'untrack gitignore' },
    ],
  },
  {
    id: 'branch',
    name: 'Branches',
    cmds: [
      { task: 'List branches, newest work first', cmd: 'git branch --sort=-committerdate' },
      { task: 'List remote branches too', cmd: 'git branch -a' },
      { task: 'Make a branch and switch to it', cmd: 'git switch -c <branch>', also: 'checkout -b create new' },
      { task: 'Switch to a branch', cmd: 'git switch <branch>', also: 'checkout' },
      { task: 'Go back to the branch you were on', cmd: 'git switch -' },
      { task: 'Rename the current branch', cmd: 'git branch -m <branch>' },
      { task: 'Delete a merged branch', cmd: 'git branch -d <branch>' },
      { task: 'Delete a branch even if unmerged', cmd: 'git branch -D <branch>', note: 'Its commits stay findable in the reflog for a while.', risky: true },
      { task: 'Delete a branch on the remote', cmd: 'git push <remote> --delete <branch>', risky: true },
      { task: 'See which branches are already merged', cmd: 'git branch --merged' },
      { task: 'Bring another branch into this one', cmd: 'git merge <branch>' },
      { task: 'Merge, always making a merge commit', cmd: 'git merge --no-ff <branch>' },
      { task: 'Squash a branch into one change to commit', cmd: 'git merge --squash <branch>' },
      { task: 'Replay this branch on top of main', cmd: 'git rebase main', note: 'Rewrites this branch’s commits.', risky: true },
      { task: 'Tidy, reorder or squash recent commits', cmd: 'git rebase -i HEAD~3', note: 'Rewrites history. Don’t do it to commits others have.', risky: true, also: 'interactive squash fixup reword' },
      { task: 'Copy one commit onto this branch', cmd: 'git cherry-pick <commit>' },
      { task: 'Work on two branches at once in two folders', cmd: 'git worktree add ../<branch> <branch>' },
    ],
  },
  {
    id: 'remote',
    name: 'Share',
    cmds: [
      { task: 'Get new commits without changing your files', cmd: 'git fetch <remote>' },
      { task: 'Fetch and drop branches deleted on the remote', cmd: 'git fetch --prune' },
      { task: 'Get and merge new commits', cmd: 'git pull' },
      { task: 'Get new commits and rebase yours on top', cmd: 'git pull --rebase' },
      { task: 'Push a new branch and track it', cmd: 'git push -u <remote> <branch>', also: 'upstream set' },
      { task: 'Push', cmd: 'git push' },
      { task: 'Force push, but only if nobody else pushed', cmd: 'git push --force-with-lease', note: 'Safer than --force: it refuses if the remote moved.', risky: true },
      { task: 'List remotes and their addresses', cmd: 'git remote -v' },
      { task: 'Add a remote', cmd: 'git remote add <remote> <url>' },
      { task: 'Change a remote’s address', cmd: 'git remote set-url <remote> <url>', also: 'ssh https' },
      { task: 'Track the original repo of a fork', cmd: 'git remote add upstream <url>' },
    ],
  },
  {
    id: 'undo',
    name: 'Undo',
    cmds: [
      { task: 'Unstage a file, keep the changes', cmd: 'git restore --staged <file>', also: 'reset' },
      { task: 'Throw away changes to a file', cmd: 'git restore <file>', note: 'Uncommitted changes to it are gone.', risky: true, also: 'discard checkout' },
      { task: 'Get a file back as it was in a commit', cmd: 'git restore --source <commit> <file>' },
      { task: 'Undo the last commit, keep its changes staged', cmd: 'git reset --soft HEAD~1' },
      { task: 'Undo the last commit, keep changes unstaged', cmd: 'git reset HEAD~1' },
      { task: 'Undo the last commit and its changes', cmd: 'git reset --hard HEAD~1', note: 'The changes are gone from your files.', risky: true },
      { task: 'Make the branch match the remote exactly', cmd: 'git reset --hard <remote>/<branch>', note: 'Drops local commits and changes.', risky: true },
      { task: 'Undo a pushed commit with a new commit', cmd: 'git revert <commit>', note: 'Safe for shared branches: history isn’t rewritten.' },
      { task: 'Find a lost commit or branch', cmd: 'git reflog', also: 'recover deleted' },
      { task: 'Bring back a deleted branch', cmd: 'git branch <branch> <commit>', note: 'Find the commit with git reflog first.' },
      { task: 'Stop a merge that went wrong', cmd: 'git merge --abort' },
      { task: 'Stop a rebase and go back', cmd: 'git rebase --abort' },
      { task: 'Delete untracked files (see first with -n)', cmd: 'git clean -fd', note: 'Run git clean -nd first to see what would go.', risky: true },
    ],
  },
  {
    id: 'stash',
    name: 'Stash',
    cmds: [
      { task: 'Put changes aside for later', cmd: 'git stash push -m "wip"', also: 'save shelve' },
      { task: 'Put aside untracked files too', cmd: 'git stash -u' },
      { task: 'List stashes', cmd: 'git stash list' },
      { task: 'Bring back the latest stash', cmd: 'git stash pop' },
      { task: 'Apply a stash but keep it in the list', cmd: 'git stash apply stash@{0}' },
      { task: 'See what’s in a stash', cmd: 'git stash show -p stash@{0}' },
      { task: 'Delete a stash', cmd: 'git stash drop stash@{0}', risky: true },
    ],
  },
  {
    id: 'history',
    name: 'History',
    cmds: [
      { task: 'Compact history as a graph', cmd: 'git log --oneline --graph --decorate --all' },
      { task: 'History of one file, following renames', cmd: 'git log --follow -p -- <file>' },
      { task: 'Who changed each line of a file', cmd: 'git blame <file>' },
      { task: 'Show what one commit changed', cmd: 'git show <commit>' },
      { task: 'Commits that mention some text in the code', cmd: 'git log -S "text"', also: 'pickaxe search' },
      { task: 'Commits whose message mentions a word', cmd: 'git log --grep "word"' },
      { task: 'Commits on this branch not on main', cmd: 'git log main..HEAD' },
      { task: 'See unstaged changes', cmd: 'git diff' },
      { task: 'See staged changes', cmd: 'git diff --staged' },
      { task: 'Compare two branches, file names only', cmd: 'git diff --stat main..<branch>' },
      { task: 'Commits per person', cmd: 'git shortlog -sn' },
      { task: 'Find the commit that broke something', cmd: 'git bisect start', note: 'Then mark commits with git bisect good / bad.', also: 'bisect bug' },
      { task: 'Search tracked files for text', cmd: 'git grep -n "text"' },
    ],
  },
  {
    id: 'tags',
    name: 'Tags',
    cmds: [
      { task: 'Tag a release', cmd: 'git tag -a v1.0.0 -m "Version 1.0.0"', also: 'version' },
      { task: 'List tags in version order', cmd: 'git tag --sort=-v:refname' },
      { task: 'Push tags', cmd: 'git push --tags' },
      { task: 'Delete a tag here and on the remote', cmd: 'git tag -d v1.0.0 && git push <remote> --delete v1.0.0', risky: true },
      { task: 'Describe this commit from the last tag', cmd: 'git describe --tags' },
    ],
  },
  {
    id: 'sub',
    name: 'Submodules',
    cmds: [
      { task: 'Add a repo inside this one', cmd: 'git submodule add <url> <path>' },
      { task: 'Fetch submodules after cloning', cmd: 'git submodule update --init --recursive' },
      { task: 'Move submodules to their latest commit', cmd: 'git submodule update --remote' },
    ],
  },
];

export const ALL_CMDS = GIT_GROUPS.flatMap((g) => g.cmds.map((c) => ({ ...c, group: g.id })));

/** Replace placeholders with the user's values (those left empty stay as placeholders). */
export function fillIn(cmd: string, vals: Partial<Record<Holder, string>>): string {
  return cmd.replace(/<(branch|remote|file|commit)>/g, (m, k: Holder) => vals[k]?.trim() || m);
}
