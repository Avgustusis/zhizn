// Запуск внешних программ (git, npm, Claude Code, Codex) без сторонних библиотек.
import {spawn, execFileSync} from 'node:child_process'

export const isWin = process.platform === 'win32'

// npm и npx на Windows — это .cmd-файлы, а их запускают только через оболочку.
const viaShell = exe => isWin && (/^(npm|npx)$/i.test(exe) || /\.(cmd|bat)$/i.test(exe))

export function start(cmd, {cwd, env, input = ''} = {}) {
  const [exe, ...args] = cmd
  const child = spawn(exe, args, {
    cwd, env: {...process.env, ...env}, windowsHide: true, shell: viaShell(exe),
    // На Linux и macOS — своя группа процессов, чтобы остановить и всех потомков.
    detached: !isWin,
  })
  child.stdin.on('error', () => {})
  child.stdin.end(input, 'utf8')
  return child
}

// Останавливает программу вместе со всем, что она успела запустить.
export function stopTree(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return
  try {
    if (isWin) execFileSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {windowsHide: true, stdio: 'ignore'})
    else process.kill(-child.pid, 'SIGTERM')
  } catch {
    try { child.kill() } catch { /* уже завершилась */ }
  }
}

// Запускает программу и ждёт конца. Никогда не бросает исключение: код -1 — не запустилась или прервана.
export function exec(cmd, {cwd, env, input, timeoutMs = 120000, keep = 100000} = {}) {
  return new Promise(resolve => {
    let out = '', err = '', timedOut = false, done = false, child
    const cut = s => (s.length > keep ? s.slice(-keep) : s)
    try {
      child = start(cmd, {cwd, env, input})
    } catch (e) {
      resolve({code: -1, out, err: e.message, timedOut})
      return
    }
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', s => { out = cut(out + s) })
    child.stderr.on('data', s => { err = cut(err + s) })
    const timer = setTimeout(() => { timedOut = true; stopTree(child) }, timeoutMs)
    const finish = code => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve({code: timedOut || typeof code !== 'number' ? -1 : code, out, err, timedOut})
    }
    child.on('error', e => { err += (err ? '\n' : '') + e.message; finish(-1) })
    child.on('close', finish)
  })
}

const ESC = new RegExp(String.fromCharCode(27) + '\\[[0-9;?]*[ -/]*[@-~]', 'g')
export const plain = s => String(s ?? '').replace(ESC, '')
export function tail(s, n) {
  const text = String(s ?? '').trim()
  return text.length > n ? '…' + text.slice(-n) : text
}
