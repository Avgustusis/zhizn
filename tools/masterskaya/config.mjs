// Настройки по умолчанию. Свои значения кладутся в local/config.json — пример в config.example.json.
import {existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'

// Правило на команду и на команду с аргументами — и для Bash, и для PowerShell (Claude Code на Windows).
const rules = prefixes => prefixes.flatMap(p => ['Bash', 'PowerShell'].flatMap(tool => [`${tool}(${p})`, `${tool}(${p} *)`]))

const LOOK = ['git status', 'git diff', 'git log', 'git show', 'git grep', 'git ls-files', 'git blame',
  'ls', 'cat', 'head', 'tail', 'wc', 'grep', 'rg']
const MAKE = ['npm run', 'npm test', 'npx tsc', 'npx vitest', 'npx oxlint', 'npx tsx', 'node', 'mkdir', 'mv', 'cp']
const FORBID = ['git commit', 'git push', 'git merge', 'git rebase', 'git reset', 'git checkout', 'git switch',
  'git stash', 'git clean', 'rm -rf']

const READ = ['Read', 'Glob', 'Grep', 'TodoWrite', ...rules(LOOK)]

export const DEFAULTS = {
  port: 41732,
  repoUrl: 'https://github.com/Avgustusis/zhizn.git',
  baseBranch: 'main',
  // Пути к программам: null — искать в глобальной установке npm (как в первой Мастерской).
  claude: null,
  codex: null,
  claudeRead: READ,
  claudeWrite: [...READ, 'Edit', 'Write', 'NotebookEdit', ...rules(MAKE)],
  claudeDeny: [...rules(FORBID), 'WebFetch', 'WebSearch'],
  codexSandbox: 'workspace-write',
  agentEnv: {},
  install: ['npm', 'ci', '--no-audit', '--no-fund'],
  check: ['npm', 'run', 'check'],
  turnMinutes: 30,
  installMinutes: 15,
  checkMinutes: 15,
  taskTurns: 12,
  extraTurns: 6,
  coolMinutes: 20,
  maxOpenTasks: 6,
}

export function loadConfig(dataDir) {
  const file = join(dataDir, 'config.json')
  if (!existsSync(file)) return {...DEFAULTS}
  try {
    return {...DEFAULTS, ...JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))}
  } catch (e) {
    throw new Error(`Не читается ${file}: ${e.message}`)
  }
}
