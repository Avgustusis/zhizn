// Запуск Claude Code и Codex CLI в папке задачи и чтение их потока событий (JSON по строке).
import {existsSync} from 'node:fs'
import {join, isAbsolute} from 'node:path'
import {createInterface} from 'node:readline'
import {start, stopTree, isWin} from './proc.mjs'

// Путь к программе: из настроек или из глобальной установки npm (там их нашла первая Мастерская).
export function commandOf(agent, cfg) {
  const own = cfg[agent.toLowerCase()]
  if (own) return [].concat(own)
  const npm = join(process.env.APPDATA || '', 'npm', 'node_modules')
  if (agent === 'Claude') return [isWin ? join(npm, '@anthropic-ai', 'claude-code', 'bin', 'claude.exe') : 'claude']
  return [isWin
    ? join(npm, '@openai', 'codex', 'node_modules', '@openai', 'codex-win32-x64', 'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe')
    : 'codex']
}

export function isInstalled(agent, cfg) {
  const exe = commandOf(agent, cfg)[0]
  return !isAbsolute(exe) || existsSync(exe)
}

// Ключи запуска сверены со справкой Claude Code 2.1.352 и Codex CLI 0.178.0.
export function argsOf(agent, mode, cfg) {
  const work = mode === 'work'
  if (agent === 'Claude') {
    return ['-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--strict-mcp-config',
      // acceptEdits — правки файлов в папке задачи без вопросов; dontAsk — всё, что не разрешено списком, запрещено.
      '--permission-mode', work ? 'acceptEdits' : 'dontAsk',
      '--permission-prompts', 'none',
      '--disallowedTools', ...cfg.claudeDeny, ...(work ? [] : ['Edit', 'Write', 'NotebookEdit']),
      '--allowedTools', ...(work ? cfg.claudeWrite : cfg.claudeRead)]
  }
  return ['exec', '--json', '--skip-git-repo-check', '--ephemeral',
    '-s', work ? cfg.codexSandbox : 'read-only',
    '-c', 'approval_policy=never', '-c', 'mcp_servers={}', '-']
}

// Короткая строка о действии агента для живой ленты.
function describe(name, input = {}) {
  if (name === 'Bash' || name === 'PowerShell') return '$ ' + String(input.command || '').split('\n')[0]
  if (['Edit', 'Write', 'NotebookEdit'].includes(name)) return '✎ ' + (input.file_path || input.notebook_path || '')
  if (name === 'Read') return '· читает ' + (input.file_path || '')
  if (name === 'Grep' || name === 'Glob') return '· ищет ' + (input.pattern || '')
  return '· ' + name
}

// Один ход агента. Возвращает {done: Promise<{ok, text, error}>, stop()}.
export function runAgent({agent, mode, cwd, prompt, cfg, timeoutMs, onEvent = () => {}}) {
  let child = null, stopped = false
  const done = new Promise(resolve => {
    const texts = []
    let final = '', error = '', note = '', stderr = '', finished = false, timedOut = false
    try {
      child = start([...commandOf(agent, cfg), ...argsOf(agent, mode, cfg)], {cwd, input: prompt, env: cfg.agentEnv})
    } catch (e) {
      resolve({ok: false, text: '', error: e.message})
      return
    }
    const timer = setTimeout(() => { timedOut = true; stopTree(child) }, timeoutMs)
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', s => { stderr = (stderr + s).slice(-4000) })

    const claude = x => {
      if (x.type === 'assistant') {
        for (const c of x.message?.content || []) {
          if (c.type === 'text' && c.text?.trim()) { texts.push(c.text); onEvent({kind: 'say', text: c.text}) }
          if (c.type === 'tool_use') onEvent({kind: 'tool', text: describe(c.name, c.input)})
        }
      }
      if (x.type === 'result') {
        if (x.is_error || (x.subtype && x.subtype !== 'success')) error = String(x.result || x.subtype || 'ошибка Claude')
        else final = String(x.result || '')
      }
    }
    const codex = x => {
      const it = x.item || {}
      if (x.type === 'item.started' && it.type === 'command_execution') onEvent({kind: 'tool', text: '$ ' + it.command})
      if (x.type === 'item.completed') {
        if (it.type === 'agent_message' && it.text?.trim()) { texts.push(it.text); onEvent({kind: 'say', text: it.text}) }
        if (it.type === 'file_change') for (const c of it.changes || []) onEvent({kind: 'tool', text: '✎ ' + c.path})
        if (it.type === 'command_execution' && it.exit_code) onEvent({kind: 'tool', text: `  ↳ код выхода ${it.exit_code}`})
      }
      if (x.type === 'turn.failed') error = String(x.error?.message || 'ошибка Codex')
      if (x.type === 'error' && x.message) note = String(x.message)
    }
    createInterface({input: child.stdout}).on('line', line => {
      let x
      try { x = JSON.parse(line) } catch { return }
      if (agent === 'Claude') claude(x)
      else codex(x)
    })

    const finish = code => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      const text = (agent === 'Claude' ? final || texts.at(-1) : texts.join('\n\n')) || ''
      const ok = !timedOut && !stopped && !error && code === 0 && !!text.trim()
      let why = ''
      if (timedOut) why = `Ход шёл дольше ${Math.round(timeoutMs / 60000)} мин и остановлен.`
      else if (stopped) why = 'Ход остановлен.'
      else if (!ok) {
        why = error || note || stderr.trim().split('\n').filter(Boolean).at(-1) ||
          `${agent} завершился без ответа (код ${code}). Проверьте, что выполнен вход и не исчерпан лимит.`
      }
      resolve({ok, text, error: why.slice(0, 600), timedOut})
    }
    child.on('error', e => {
      error ||= e.code === 'ENOENT' ? `${agent} не найден: ${commandOf(agent, cfg)[0]}` : e.message
      finish(-1)
    })
    child.on('close', finish)
  })
  return {done, stop: () => { stopped = true; stopTree(child) }}
}
