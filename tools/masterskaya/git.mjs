// Работа с Git: своя копия репозитория, папка на каждую задачу, коммиты, слияние, отправка.
import {existsSync, readFileSync, renameSync, rmSync} from 'node:fs'
import {join} from 'node:path'
import {exec} from './proc.mjs'

// Без вопросов в терминале и с английскими сообщениями — их разбирает программа.
const ENV = {GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C', LANGUAGE: 'en'}

const identity = name => [
  '-c', `user.name=Мастерская${name ? ' · ' + name : ''}`,
  '-c', `user.email=${name ? name.toLowerCase() : 'masterskaya'}@masterskaya.invalid`,
]

// Имя команды для сообщения об ошибке: без ключей и значений после -c.
function label(args) {
  const words = []
  for (let i = 0; i < args.length && words.length < 2; i++) {
    if (args[i] === '-c') i++
    else if (!args[i].startsWith('-')) words.push(args[i])
  }
  return words.join(' ')
}

export async function git(cwd, args, {timeoutMs = 120000, input, ok = [0]} = {}) {
  const r = await exec(['git', '-c', 'core.quotepath=false', ...args], {cwd, env: ENV, input, timeoutMs})
  if (ok && !ok.includes(r.code)) {
    const why = (r.err || r.out).trim().slice(-500) || (r.timedOut ? 'не уложился во время' : 'код ' + r.code)
    throw new Error(`git ${label(args)}: ${why}`)
  }
  return r
}

// Первое скачивание — во временную папку, чтобы оборванное не выглядело готовым.
export async function clone(url, dir) {
  const temp = dir + '.tmp'
  rmSync(temp, {recursive: true, force: true})
  await git(undefined, ['clone', '--quiet', url, temp], {timeoutMs: 30 * 60000})
  await git(temp, ['config', 'core.longpaths', 'true'])
  renameSync(temp, dir)
}

export const fetchOrigin = repo => git(repo, ['fetch', '--quiet', '--prune', 'origin'], {timeoutMs: 10 * 60000})

export async function branchExists(repo, branch) {
  return (await git(repo, ['rev-parse', '--verify', '--quiet', 'refs/heads/' + branch], {ok: [0, 1]})).code === 0
}

// Отдельная рабочая папка задачи на своей ветке. fresh — начать ветку заново от base.
export async function addWorktree(repo, dir, branch, base, fresh) {
  await git(repo, ['worktree', 'prune'])
  if (existsSync(join(dir, '.git'))) return
  rmSync(dir, {recursive: true, force: true})
  if (!fresh && await branchExists(repo, branch)) await git(repo, ['worktree', 'add', '--quiet', dir, branch])
  else await git(repo, ['worktree', 'add', '--quiet', '-B', branch, dir, base])
}

export async function removeWorktree(repo, dir) {
  if (existsSync(dir)) {
    await git(repo, ['worktree', 'remove', '--force', dir], {ok: null, timeoutMs: 10 * 60000})
    if (existsSync(dir)) rmSync(dir, {recursive: true, force: true, maxRetries: 3})
  }
  await git(repo, ['worktree', 'prune'], {ok: null})
}

export const head = async dir => (await git(dir, ['rev-parse', 'HEAD'])).out.trim()
export const currentBranch = async dir => (await git(dir, ['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim()
export const inMerge = async dir => (await git(dir, ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], {ok: [0, 1]})).code === 0

// Коммит всего, что изменилось; если идёт слияние — завершает его. Возвращает, был ли коммит.
export async function commitAll(dir, name, message) {
  await git(dir, ['add', '-A'])
  const same = (await git(dir, ['diff', '--cached', '--quiet'], {ok: [0, 1]})).code === 0
  if (same && !(await inMerge(dir))) return false
  await git(dir, [...identity(name), 'commit', '--quiet', '--no-verify', '-F', '-'], {input: message})
  return true
}

// Есть ли на ветке свои правки относительно base (без учёта чужих, влитых из base).
export async function changedSince(dir, base) {
  return (await git(dir, ['diff', '--quiet', `${base}...HEAD`], {ok: [0, 1]})).code === 1
}

export const stat = async (dir, base) => (await git(dir, ['diff', '--stat=120', '--stat-count=30', `${base}...HEAD`])).out.trimEnd()
const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one
  : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many)

// «3 файла, +40 −2» — размер правок между двумя коммитами.
export async function shortstat(dir, from, to) {
  const s = (await git(dir, ['diff', '--shortstat', from, to])).out
  const num = re => Number(re.exec(s)?.[1] || 0)
  const files = num(/(\d+) files? changed/)
  return files ? `${files} ${plural(files, 'файл', 'файла', 'файлов')}, +${num(/(\d+) insertion/)} −${num(/(\d+) deletion/)}` : ''
}

// Вливает base в ветку задачи. Возвращает список файлов с конфликтом (пустой — всё влилось).
export async function mergeIn(dir, base) {
  const r = await git(dir, [...identity(''), 'merge', '--no-edit', base], {ok: [0, 1], timeoutMs: 5 * 60000})
  if (r.code === 0) return []
  const files = (await git(dir, ['diff', '--name-only', '--diff-filter=U'])).out.split('\n').map(s => s.trim()).filter(Boolean)
  if (!files.length) throw new Error('git merge: ' + (r.err || r.out).trim().slice(-400))
  return files
}

const MARK = /^(<{7}|>{7})( |$)/m
export function markersLeft(dir, files) {
  return files.filter(file => {
    try { return MARK.test(readFileSync(join(dir, file), 'utf8')) } catch { return false }
  })
}

export async function push(dir, refspec, force) {
  const r = await git(dir, ['push', ...(force ? ['--force'] : []), 'origin', refspec], {ok: null, timeoutMs: 5 * 60000})
  const text = (r.err + '\n' + r.out).trim()
  return {ok: r.code === 0, rejected: /rejected|non-fast-forward|fetch first/i.test(text), error: text.slice(-500)}
}
