// Мастерская 2 — доска задач, очередь ходов, коммиты, слияние с main и публикация.
import {existsSync, mkdirSync, readFileSync, writeFileSync, renameSync} from 'node:fs'
import {join, sep} from 'node:path'
import {exec, plain, tail} from './proc.mjs'
import * as G from './git.mjs'
import {runAgent, isInstalled} from './agents.mjs'
import {AGENTS, other, parseTurn, buildPrompt, reviewText, conflictText, checkText, commitMessage} from './protocol.mjs'

export const DEFAULT_SETTINGS = {running: false, publish: 'branch', autonomy: false, dailyTurns: 40}
const OPEN = ['proposed', 'active', 'waiting']
const pad = n => String(n).padStart(3, '0')

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback
  try {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    // Испорченный файл не затираем молча: откладываем в сторону.
    renameSync(file, `${file}.broken-${Date.now()}`)
    console.error(`Файл ${file} повреждён и отложен в сторону; начинаю с пустого.`)
    return fallback
  }
}

function writeJson(file, data) {
  writeFileSync(file + '.tmp', JSON.stringify(data))
  renameSync(file + '.tmp', file)
}

const readText = file => { try { return readFileSync(file, 'utf8') } catch { return '' } }

export class Workshop {
  constructor(dir, cfg) {
    this.dir = dir
    this.cfg = cfg
    mkdirSync(dir, {recursive: true})
    this.repo = join(dir, 'repo')
    this.files = {board: join(dir, 'board.json'), settings: join(dir, 'settings.json')}
    this.board = {seq: 0, day: {date: '', turns: 0}, tasks: [], ...readJson(this.files.board, {})}
    this.settings = {...DEFAULT_SETTINGS, ...readJson(this.files.settings, {})}
    this.installed = Object.fromEntries(AGENTS.map(a => [a, isInstalled(a, cfg)]))
    this.version = 1
    this.live = null          // что прямо сейчас делает агент
    this.activity = ''        // чем занята сама Мастерская
    this.current = null       // {task, stop} — идущий ход
    this.working = null       // номер задачи, над которой идёт шаг
    this.rest = {Claude: 0, Codex: 0}
    this.wake = null
    this.closed = false
    for (const t of this.board.tasks) {
      if (t.running) {
        this.note(t, `Ход ${t.running} прерван: Мастерская была закрыта. Несохранённые правки остались в рабочей папке.`)
        t.running = null
      }
    }
    this.save()
  }

  // ── Хранение и уведомление страницы ─────────────────────────────────────

  touch() { this.version++ }
  save() { writeJson(this.files.board, this.board); this.touch() }
  kick() { this.wake?.() }

  wait(ms) {
    return new Promise(resolve => {
      const timer = setTimeout(done, ms)
      const self = this
      function done() { clearTimeout(timer); self.wake = null; resolve() }
      this.wake = done
    })
  }

  wt(t) { return join(this.dir, 'work', pad(t.id)) }
  branch(t) { return 'ms/' + pad(t.id) }
  base() { return 'origin/' + this.cfg.baseBranch }

  get(id) {
    const t = this.board.tasks.find(x => x.id === Number(id))
    if (!t) throw new Error('Задача не найдена.')
    return t
  }

  note(t, text) {
    t.messages.push({who: 'Мастерская', time: Date.now(), text})
    t.updated = Date.now()
    this.touch()
  }

  // Задача ждёт автора. Закрытые задачи не трогаем.
  hold(t, reason) {
    if (t.status === 'done' || t.status === 'cancelled') return
    t.status = 'waiting'
    t.reason = reason
    t.updated = Date.now()
  }

  finish(t, result) {
    t.status = 'done'
    t.step = 'done'
    t.next = null
    t.reason = ''
    t.question = ''
    t.result = result || t.result || ''
    t.finished = Date.now()
  }

  async cleanup(t) {
    try { await G.removeWorktree(this.repo, this.wt(t)) } catch { /* папку уберём в другой раз */ }
  }

  busy(t, text) { this.activity = `№${t.id}: ${text}`; this.touch() }

  rollDay() {
    if (this.board.day.date !== today()) this.board.day = {date: today(), turns: 0}
  }

  // ── Действия с доски ───────────────────────────────────────────────────

  addTask({title, text, starter = 'Claude', mode = 'work'} = {}, from = 'Автор', active = true) {
    const name = String(title ?? '').trim().replace(/\s+/g, ' ').slice(0, 120)
    const body = String(text ?? '').trim()
    if (!name) throw new Error('Нужно название задачи.')
    if (body.length > 20000) throw new Error('Описание длиннее 20 000 знаков.')
    if (!AGENTS.includes(starter)) throw new Error('Начинать может Claude или Codex.')
    if (!['work', 'talk'].includes(mode)) throw new Error('Вид задачи: работа или обсуждение.')
    const now = Date.now()
    const t = {
      id: ++this.board.seq, title: name, text: body, mode, starter, from,
      status: active ? 'active' : 'proposed', step: 'prepare', next: starter, assignment: 'Начни задачу.',
      turns: 0, turnLimit: this.cfg.taskTurns, failures: 0, checkFails: 0, pushTries: 0,
      lastChanger: null, conflicts: [], asker: null, question: '', reason: '', result: '',
      branchMade: false, running: null, created: now, updated: now,
      messages: [{who: from, kind: 'task', time: now, text: body || name}],
    }
    this.board.tasks.push(t)
    this.save()
    this.kick()
    return t
  }

  say(id, text, to) {
    const t = this.get(id)
    const body = String(text ?? '').trim()
    if (!body) throw new Error('Пустое сообщение.')
    if (body.length > 20000) throw new Error('Сообщение длиннее 20 000 знаков.')
    if (t.status === 'done' || t.status === 'cancelled') throw new Error('Задача закрыта — создайте новую.')
    const target = AGENTS.includes(to) ? to : null
    const running = this.current?.task === t.id
    t.messages.push({who: 'Автор', time: Date.now(), text: body, to: target})
    if (t.status === 'proposed') {
      // Поправка к предложенной задаче: агенты увидят её, когда автор одобрит задачу.
      if (target) t.next = target
    } else if (t.status === 'waiting') {
      const asker = t.asker
      this.reopen(t)
      if (!running && t.step === 'turn') {
        t.next = target || asker || t.next || t.starter
        t.assignment = 'Автор написал (см. «Новое от автора»). Ответь на это и продолжай задачу.'
      }
    } else if (target && !running && t.step === 'turn') t.next = target
    t.updated = Date.now()
    this.save()
    this.kick()
  }

  reopen(t) {
    t.status = 'active'
    t.reason = ''
    t.question = ''
    t.asker = null
    t.failures = 0
    t.checkFails = 0
    t.pushTries = 0
    if (t.step === 'turn' && !t.next) t.next = t.starter
    if (t.turns >= t.turnLimit) t.turnLimit = t.turns + this.cfg.extraTurns
    this.rest = {Claude: 0, Codex: 0}
  }

  async act(id, action) {
    const t = this.get(id)
    const running = this.current?.task === t.id
    if (action === 'approve') {
      if (t.status !== 'proposed') throw new Error('Задача уже не ждёт одобрения.')
      t.status = 'active'
    } else if (action === 'pause') {
      if (t.status !== 'active') throw new Error('Задача сейчас не в работе.')
      this.hold(t, 'Пауза: вы остановили задачу. Когда будете готовы, нажмите «Продолжить».')
    } else if (action === 'resume') {
      if (t.status !== 'waiting') throw new Error('Задача не ждёт продолжения.')
      const asked = t.question
      this.reopen(t)
      if (asked && t.step === 'turn' && !running) {
        t.assignment = 'Автор нажал «Продолжить», не ответив на твой вопрос. Если это не правило игры и не вопрос вкуса — ' +
          'реши сам и объясни выбор. Если решить может только автор — отложи этот вопрос и сделай остальное.'
      }
    } else if (action === 'stop') {
      if (!running) throw new Error('Сейчас по этой задаче никто не ходит.')
      this.hold(t, 'Вы остановили ход. Напишите, что делать дальше, или нажмите «Продолжить».')
      this.current.stop()
    } else if (action === 'cancel') {
      if (t.status === 'done' || t.status === 'cancelled') throw new Error('Задача уже закрыта.')
      t.status = 'cancelled'
      t.next = null
      this.note(t, `Задача отменена. Ветка ${this.branch(t)} осталась в копии репозитория.`)
      if (running) this.current.stop()
      if (this.working !== t.id) await this.cleanup(t)
    } else throw new Error('Неизвестное действие.')
    t.updated = Date.now()
    this.save()
    this.kick()
  }

  setSettings(patch = {}) {
    const s = {...this.settings}
    if ('running' in patch) s.running = !!patch.running
    if ('autonomy' in patch) s.autonomy = !!patch.autonomy
    if ('publish' in patch) {
      if (!['branch', 'main'].includes(patch.publish)) throw new Error('Публикация: branch или main.')
      s.publish = patch.publish
    }
    if ('dailyTurns' in patch) {
      const n = Math.round(Number(patch.dailyTurns))
      if (!(n >= 1 && n <= 500)) throw new Error('Ходов в день — от 1 до 500.')
      s.dailyTurns = n
    }
    this.settings = s
    writeJson(this.files.settings, s)
    this.touch()
    this.kick()
  }

  // ── Что видит страница ─────────────────────────────────────────────────

  state() {
    this.rollDay()
    const now = Date.now()
    return {
      version: this.version,
      settings: this.settings,
      activity: this.activity,
      live: this.live,
      working: this.working,
      day: {...this.board.day, limit: this.settings.dailyTurns},
      agents: Object.fromEntries(AGENTS.map(a => [a, {installed: this.installed[a], rest: Math.max(0, this.rest[a] - now)}])),
      repo: existsSync(join(this.repo, '.git')),
      info: {repoUrl: this.cfg.repoUrl, data: this.dir, maxOpenTasks: this.cfg.maxOpenTasks},
      tasks: this.board.tasks.map(t => ({
        id: t.id, title: t.title, status: t.status, step: t.step, next: t.next, mode: t.mode, from: t.from,
        turns: t.turns, turnLimit: t.turnLimit, reason: t.reason, question: t.question, asker: t.asker,
        result: t.result, published: t.published || null, updated: t.updated, finished: t.finished || 0,
      })),
    }
  }

  task(id) { return this.get(id) }

  // ── Очередь ────────────────────────────────────────────────────────────

  async run() {
    while (!this.closed) {
      let worked = false
      try {
        worked = await this.step()
      } catch (e) {
        console.error('Сбой очереди:', e?.message || e)
      }
      if (!worked) await this.wait(1500)
    }
  }

  close() {
    this.closed = true
    this.current?.stop()
    this.kick()
  }

  // Следующая задача: по номеру, у которой есть чем заняться и кому ходить.
  pick() {
    this.rollDay()
    const now = Date.now()
    return this.board.tasks
      .filter(t => t.status === 'active')
      .sort((a, b) => a.id - b.id)
      .find(t => t.step !== 'turn' ||
        (this.board.day.turns < this.settings.dailyTurns && (this.rest[t.next] || 0) <= now))
  }

  // Один шаг очереди. Возвращает false, если делать нечего.
  async step() {
    if (!this.settings.running || this.closed) return false
    const t = this.pick()
    if (!t) return false
    this.working = t.id
    try {
      if (t.step === 'prepare') await this.prepare(t)
      else if (t.step === 'integrate') await this.integrate(t)
      else await this.turn(t)
    } catch (e) {
      const why = String(e?.message || e).slice(0, 600)
      this.note(t, 'Сбой: ' + why)
      this.hold(t, 'Мастерская споткнулась: ' + why + ' Нажмите «Продолжить», чтобы повторить.')
    } finally {
      this.working = null
      this.current = null
      this.live = null
      this.activity = ''
      if (t.status === 'done' || t.status === 'cancelled') await this.cleanup(t)
      this.save()
    }
    return true
  }

  // Рабочая папка задачи: своя ветка от свежего main и установленные пакеты.
  async prepare(t) {
    if (!existsSync(join(this.repo, '.git'))) {
      this.busy(t, 'скачиваю репозиторий «Жизни» — в первый раз это несколько минут')
      await G.clone(this.cfg.repoUrl, this.repo)
    }
    this.busy(t, 'готовлю рабочую папку')
    await G.fetchOrigin(this.repo)
    await G.addWorktree(this.repo, this.wt(t), this.branch(t), this.base(), !t.branchMade)
    t.branchMade = true
    if (t.mode === 'work') await this.install(t)
    t.step = 'turn'
  }

  async install(t) {
    this.busy(t, 'устанавливаю пакеты')
    const r = await exec(this.cfg.install, {cwd: this.wt(t), timeoutMs: this.cfg.installMinutes * 60000})
    if (r.code !== 0) throw new Error('установка пакетов не удалась: ' + tail(plain(r.err || r.out), 600))
  }

  others(t) {
    const label = x => (x.status === 'proposed' ? 'предложена, ждёт одобрения' : x.status === 'waiting' ? 'ждёт автора' : 'в работе')
    return this.board.tasks.filter(x => x !== t && OPEN.includes(x.status)).slice(-10)
      .map(x => `№${x.id} «${x.title}» — ${label(x)}`)
  }

  feed(event, dir) {
    if (!this.live) return
    let text = String(event.text || '')
    for (const prefix of [dir + sep, dir.replaceAll('\\', '/') + '/', dir]) text = text.replaceAll(prefix, '')
    const list = this.live.feed
    list.push({k: event.kind, text: text.slice(0, 2000)})
    if (list.length > 80) list.splice(0, list.length - 80)
    this.touch()
  }

  // Один ход агента: запрос, работа, коммит, разбор блока «КОМУ».
  async turn(t) {
    const agent = t.next, dir = this.wt(t), cfg = this.cfg
    if (!AGENTS.includes(agent)) {
      this.hold(t, 'Неясно, чей ход. Напишите в задачу, кому продолжать.')
      return
    }
    if (!existsSync(join(dir, '.git'))) { t.step = 'prepare'; return }
    const before = await G.head(dir)
    const prompt = buildPrompt({
      task: t, agent, others: this.others(t), branch: this.branch(t),
      stat: t.mode === 'work' ? await G.stat(dir, this.base()) : '',
    })
    t.running = agent
    this.save()
    this.live = {task: t.id, agent, since: Date.now(), feed: []}
    this.busy(t, `ход ${agent}`)
    const job = runAgent({agent, mode: t.mode, cwd: dir, prompt, cfg, timeoutMs: cfg.turnMinutes * 60000, onEvent: e => this.feed(e, dir)})
    this.current = {task: t.id, stop: job.stop}
    const r = await job.done
    this.current = null
    t.running = null
    t.turns++
    this.rollDay()
    this.board.day.turns++

    // Коммит всего, что агент успел сделать, даже если ход сорвался: в main без проверки ничего не попадёт.
    let changed = false, files = '', leftover = []
    if (t.mode === 'work') {
      leftover = t.conflicts?.length ? G.markersLeft(dir, t.conflicts) : []
      if (!leftover.length) {
        await G.commitAll(dir, agent, commitMessage(agent, parseTurn(r.text).summary, t, r.ok))
        t.conflicts = []
      }
      const after = await G.head(dir)
      changed = after !== before
      if (changed) {
        files = await G.shortstat(dir, before, after)
        t.lastChanger = agent
      }
      const branch = await G.currentBranch(dir)
      if (branch !== this.branch(t)) {
        this.hold(t, `${agent} переключил рабочую папку на «${branch}». Верните ветку ${this.branch(t)} или отмените задачу.`)
        return
      }
    }
    if (t.status === 'cancelled') return

    if (!r.ok) {
      this.note(t, `${agent}: ход не завершён — ${r.error}` + (changed ? ` Сделанное сохранено (${files}).` : ''))
      if (t.status !== 'active') return // остановил автор
      t.failures = (t.failures || 0) + 1
      if (t.failures >= 3) {
        this.hold(t, `${agent} трижды не смог сделать ход. Проверьте, что ${agent} установлен, выполнен вход и не исчерпан лимит, и нажмите «Продолжить».`)
      } else if (!r.timedOut) this.rest[agent] = Date.now() + cfg.coolMinutes * 60000
      return
    }

    t.failures = 0
    const p = parseTurn(r.text)
    t.messages.push({who: agent, time: Date.now(), text: r.text, summary: p.summary, to: p.to, task: p.next, changed, files})
    t.updated = Date.now()
    for (const nt of p.newTasks.slice(0, 3)) this.propose(nt, agent, t)
    if (leftover.length) {
      t.next = agent
      t.assignment = conflictText(leftover, true)
      this.note(t, `Метки конфликта остались в ${leftover.length} файл(ах) — ход снова у ${agent}.`)
    } else await this.route(t, agent, p, changed)
    if (t.status === 'active' && t.step === 'turn' && t.turns >= t.turnLimit) {
      this.hold(t, `Задача сделала ${t.turns} ходов — это предел. Если всё идёт как надо, нажмите «Продолжить».`)
    }
  }

  // Куда идёт задача после хода. Статус «пауза» от автора не снимаем — только запоминаем, кто дальше.
  async route(t, agent, p, changed) {
    const work = t.mode === 'work'
    let to = p.to
    if (!to) {
      to = work && changed ? other(agent) : 'Автор'
      this.note(t, `${agent} не закончил ход строкой «КОМУ». ` +
        (to === 'Автор' ? 'Задача ждёт вашего решения.' : `Правки уходят ${to} на проверку.`))
      if (to !== 'Автор') {
        t.next = to
        t.assignment = reviewText(agent)
        return
      }
    }
    if (to === 'Готово') {
      if (!work) return this.finish(t, p.next || p.summary)
      if (!(await G.changedSince(this.wt(t), this.base()))) return this.finish(t, (p.next || p.summary || 'Готово') + ' (правок в файлах нет)')
      if (changed || !t.lastChanger || t.lastChanger === agent) {
        t.next = other(agent)
        t.assignment = reviewText(agent)
        this.note(t, `${agent} считает работу готовой. Принимает ${t.next}: правки проверяет не тот, кто их делал.`)
        return
      }
      t.step = 'integrate'
      t.next = null
      t.result = p.next || p.summary
      t.checkFails = 0
      t.pushTries = 0
      this.note(t, `${agent} принял работу. Мастерская сольёт ветку с main, запустит проверку и опубликует.`)
      return
    }
    if (to === 'Автор') {
      t.asker = agent
      t.next = agent
      t.question = p.next || p.summary || 'Нужен ваш ответ.'
      this.hold(t, `Вопрос от ${agent}`)
      return
    }
    t.next = to
    t.assignment = to === agent
      ? `Продолжай сам. Твой план на этот ход: ${p.next || 'доделать начатое'}`
      : `${agent} передал тебе: ${p.next || p.summary || 'продолжи задачу'}`
  }

  propose({title, text}, agent, parent) {
    const open = this.board.tasks.filter(x => OPEN.includes(x.status)).length
    const auto = this.settings.autonomy && open < this.cfg.maxOpenTasks
    const body = (text || title) + `\n\n(Предложил ${agent} во время задачи №${parent.id}.)`
    const t = this.addTask({title, text: body, starter: agent, mode: 'work'}, agent, auto)
    this.note(parent, `${agent} предложил новую задачу №${t.id} «${t.title}»` +
      (auto ? ' — она встала в очередь.' : ' — она ждёт вашего одобрения.'))
  }

  // Принятая работа: слить свежий main, проверить, отправить на GitHub.
  async integrate(t) {
    const dir = this.wt(t), cfg = this.cfg
    if (!existsSync(join(dir, '.git'))) {
      this.hold(t, `Рабочая папка задачи пропала, а ветка ${this.branch(t)} осталась. Отмените задачу и создайте новую.`)
      return
    }
    this.busy(t, 'сливаю с main')
    await G.fetchOrigin(this.repo)
    const lock = readText(join(dir, 'package-lock.json'))
    const conflicts = await G.mergeIn(dir, this.base())
    if (conflicts.length) {
      t.conflicts = conflicts
      t.step = 'turn'
      t.next = t.lastChanger || t.starter
      t.assignment = conflictText(conflicts, false)
      this.note(t, `Пока вы работали, main изменился, и правки столкнулись (файлов: ${conflicts.length}). Конфликт разрешает ${t.next}.`)
      return
    }
    if (readText(join(dir, 'package-lock.json')) !== lock) await this.install(t)

    this.busy(t, 'проверка npm run check')
    const c = await exec(cfg.check, {cwd: dir, timeoutMs: cfg.checkMinutes * 60000, env: {FORCE_COLOR: '0', NO_COLOR: '1', CI: '1'}})
    if (c.code !== 0) {
      t.checkFails = (t.checkFails || 0) + 1
      if (t.checkFails >= 3) {
        this.note(t, 'Проверка перед слиянием упала в третий раз.')
        this.hold(t, 'Проверка npm run check перед слиянием упала трижды. Нужен ваш взгляд.')
        return
      }
      t.step = 'turn'
      t.next = t.lastChanger || t.starter
      t.assignment = checkText(tail(plain(c.out + '\n' + c.err), 3000))
      this.note(t, `Проверка npm run check перед слиянием не прошла — задача вернулась к ${t.next}.`)
      return
    }

    const toMain = this.settings.publish === 'main'
    const ref = toMain ? cfg.baseBranch : this.branch(t)
    this.busy(t, toMain ? 'публикую в main' : 'отправляю ветку на GitHub')
    const pushed = await G.push(dir, `HEAD:refs/heads/${ref}`, !toMain)
    if (!pushed.ok) {
      t.pushTries = (t.pushTries || 0) + 1
      if (toMain && pushed.rejected && t.pushTries < 4) {
        this.note(t, 'main успел измениться — сливаю ещё раз.')
        return
      }
      this.hold(t, `Не удалось отправить на GitHub: ${pushed.error} Проверьте, что git push работает на этом компьютере, и нажмите «Продолжить».`)
      return
    }
    const sha = (await G.head(dir)).slice(0, 7)
    t.published = {ref, sha}
    this.note(t, toMain
      ? `Опубликовано в main (${sha}).`
      : `Ветка ${ref} отправлена на GitHub (${sha}). Влить её в main можно на GitHub или попросить Claude.`)
    this.finish(t, t.result)
  }
}
