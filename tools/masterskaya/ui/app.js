'use strict'
// Страница Мастерской 2: доска задач слева, ход задачи справа. Опрос сервера раз в секунду.
const $ = id => document.getElementById(id)
function el(tag, text, cls) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (cls) node.className = cls
  return node
}

let S = {tasks: [], settings: {}, agents: {}, day: {}}
let T = null
let sel = Number(location.hash.slice(1)) || 0
let threadKey = ''
let reading = false
let posting = false
const drafts = {}

const START_HINT = 'Задача в очереди. Чтобы пошла работа, нажмите ▶ Запустить слева.'
const LABEL = {proposed: 'Предложена', active: 'В работе', waiting: 'Ждёт вас', done: 'Готово', cancelled: 'Отменена'}
const ICON = {Claude: '✳', Codex: '‹›', 'Автор': 'А', 'Мастерская': '⚙'}

async function api(path, data) {
  const res = await fetch('/' + path, {
    method: data ? 'POST' : 'GET',
    headers: {'X-Workshop': '1', 'Content-Type': 'application/json'},
    body: data ? JSON.stringify(data) : undefined,
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(out.error || 'Сервер не ответил')
  return out
}

const notice = text => { $('notice').textContent = text || '' }
const time = ms => new Date(ms).toLocaleTimeString('ru', {hour: '2-digit', minute: '2-digit'})
function when(ms) {
  const d = new Date(ms)
  return d.toDateString() === new Date().toDateString() ? time(ms) : d.toLocaleDateString('ru', {day: 'numeric', month: 'short'}) + ' ' + time(ms)
}
function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
const limitReached = () => (S.day?.turns ?? 0) >= (S.day?.limit ?? Infinity)

function stage(t) {
  if (t.status !== 'active') return LABEL[t.status]
  if (S.live?.task === t.id) return 'ходит ' + S.live.agent
  if (S.working === t.id) return 'Мастерская работает'
  if (t.step === 'prepare') return 'ждёт подготовки'
  if (t.step === 'integrate') return 'ждёт слияния'
  return 'следующий ход: ' + t.next
}

// ── Данные ─────────────────────────────────────────────────────────────────

function select(id) {
  if (T) drafts[T.id] = $('text').value
  sel = id
  T = null
  threadKey = ''
  location.hash = id ? String(id) : ''
  $('text').value = drafts[id] || ''
  notice('')
  document.body.classList.remove('open')
  load()
}

async function load() {
  if (sel) {
    try { T = await api('task?id=' + sel) } catch { T = null; sel = 0 }
  } else T = null
  render()
}

async function refresh() {
  if (reading) return
  reading = true
  try {
    const next = await api('state?v=' + (S.version || 0))
    document.body.classList.remove('offline')
    if (next.version) {
      S = next
      if (sel) {
        try { T = await api('task?id=' + sel) } catch { T = null; sel = 0 }
      }
      render()
    } else renderLive()
  } catch {
    document.body.classList.add('offline')
    $('activity').textContent = 'Нет связи с сервером. Окно Мастерской открыто?'
    S.version = 0
  } finally {
    reading = false
  }
}

// ── Отрисовка ──────────────────────────────────────────────────────────────

function render() {
  renderSide()
  renderMain()
  renderLive()
}

function renderSide() {
  const s = S.settings || {}
  $('run').textContent = s.running ? '■ Остановить очередь' : '▶ Запустить'
  $('run').classList.toggle('on', !!s.running)
  $('activity').textContent = S.activity ||
    (!s.running ? 'Очередь стоит' : limitReached() ? 'Дневной лимит ходов исчерпан — продолжу завтра' : 'Жду задач')
  $('agents').replaceChildren(...['Claude', 'Codex'].map(a => {
    const info = S.agents?.[a] || {}
    const tag = el('span', a, 'agent ' + (!info.installed ? 'bad' : info.rest ? 'rest' : 'ok'))
    tag.title = !info.installed ? a + ' не найден на этом компьютере'
      : info.rest ? 'Отдыхает после сбоя ещё ' + clock(info.rest) : a + ' готов'
    return tag
  }))
  $('limits').textContent = `Ходов сегодня: ${S.day?.turns ?? 0} из ${S.day?.limit ?? '—'}`

  const groups = [
    ['Ждут вас', t => t.status === 'waiting' || t.status === 'proposed', 99],
    ['В работе', t => t.status === 'active', 99],
    ['Готово', t => t.status === 'done', 15],
    ['Отменены', t => t.status === 'cancelled', 5],
  ]
  const nodes = []
  for (const [name, fit, most] of groups) {
    const closed = name === 'Готово' || name === 'Отменены'
    const list = S.tasks.filter(fit)
      .sort((a, b) => (closed ? (b.finished || b.updated) - (a.finished || a.updated) : a.id - b.id))
      .slice(0, most)
    if (!list.length) continue
    nodes.push(el('small', name.toUpperCase()))
    for (const t of list) {
      const item = el('button', '', `item ${t.status}${t.id === sel ? ' current' : ''}${S.live?.task === t.id ? ' busy' : ''}`)
      item.append(el('span', `№${t.id} ${t.title}`, 'name'), el('span', stage(t), 'stage'))
      item.title = t.title
      item.onclick = () => select(t.id)
      nodes.push(item)
    }
  }
  if (!nodes.length) nodes.push(el('p', 'Задач пока нет.', 'empty'))
  $('lists').replaceChildren(...nodes)
}

function renderMain() {
  const t = T
  $('welcome').hidden = !!t
  $('bottom').hidden = !t
  $('title').textContent = t ? `№${t.id} · ${t.title}` : 'Мастерская 2'
  $('chip').textContent = t ? (t.mode === 'talk' ? 'обсуждение · ' : '') + stage(t) : ''
  $('chip').className = t ? 'chip ' + t.status : ''
  renderActions(t)
  if (!t) {
    renderChecks()
    $('thread').replaceChildren()
    $('card').replaceChildren()
    threadKey = ''
    return
  }
  const key = `${t.id}|${t.messages.length}|${t.status}`
  if (key !== threadKey) {
    const sc = $('scroll')
    const follow = !threadKey.startsWith(t.id + '|') || sc.scrollHeight - sc.scrollTop - sc.clientHeight < 160
    $('thread').replaceChildren(...t.messages.map(message))
    threadKey = key
    if (follow) sc.scrollTop = sc.scrollHeight
  }
  renderCard(t)
  const closed = t.status === 'done' || t.status === 'cancelled'
  $('composer').hidden = closed
  $('hint').hidden = closed
  $('send').disabled = posting
  $('text').placeholder = t.status === 'waiting' ? 'Ваш ответ…' : 'Напишите в задачу — увидят оба…'
  if (S.settings?.running && $('notice').textContent === START_HINT) notice('')
}

function renderChecks() {
  const rows = ['Claude', 'Codex'].map(a => {
    const ok = !!S.agents?.[a]?.installed
    return [ok, ok ? `${a} найден на компьютере` : `${a} не найден — см. README, «Если что-то не так»`]
  })
  rows.push([!!S.repo, S.repo ? 'Копия «Жизни» скачана' : 'Копия «Жизни» скачается при первой задаче'])
  $('checks').replaceChildren(...rows.map(([ok, text]) => el('div', (ok ? '✓ ' : '• ') + text, ok ? 'ok' : 'todo')))
}

function renderActions(t) {
  const box = $('actions')
  box.replaceChildren()
  if (!t) return
  const add = (label, action, cls) => {
    const b = el('button', label, cls)
    b.onclick = () => act(action)
    box.append(b)
  }
  if (t.status === 'proposed') add('Одобрить', 'approve', 'primary')
  if (t.status === 'active') add('Пауза', 'pause')
  if (t.status === 'waiting') add('Продолжить', 'resume', 'primary')
  if (t.status !== 'done' && t.status !== 'cancelled') add('Отменить', 'cancel', 'danger')
}

function line(label, text) {
  const row = el('div', '', 'line')
  row.append(el('b', label + ': '), document.createTextNode(text))
  return row
}

function message(m) {
  if (m.who === 'Мастерская') {
    const row = el('div', '', 'sys')
    row.append(el('span', '⚙ ' + m.text), el('time', when(m.time)))
    return row
  }
  const art = el('article', '', 'msg')
  const avatar = el('div', ICON[m.who] || m.who[0], 'avatar ' + (m.who === 'Автор' ? 'user' : m.who))
  const col = el('div', '', 'col')
  const by = el('div', '', 'by')
  const name = m.kind === 'task' ? (m.who === 'Автор' ? 'Задача от автора' : 'Задачу предложил ' + m.who) : m.who
  by.append(el('strong', name), el('time', when(m.time)))
  if (m.to) by.append(el('span', '→ ' + m.to, 'tag'))
  if (m.changed) by.append(el('span', 'правки: ' + (m.files || 'есть'), 'tag files'))
  col.append(by)
  if (m.kind !== 'task' && (m.who === 'Claude' || m.who === 'Codex') && (m.summary || m.task)) {
    if (m.summary) col.append(line('Итог', m.summary))
    if (m.task) col.append(line(m.to === 'Автор' ? 'Вопрос' : m.to === 'Готово' ? 'Отчёт' : 'Дальше', m.task))
    const more = el('details', '', 'full')
    more.append(el('summary', 'Полный ответ'), el('div', m.text, 'text'))
    col.append(more)
  } else col.append(el('div', m.text, 'text'))
  art.append(avatar, col)
  return art
}

function renderCard(t) {
  const card = $('card')
  card.replaceChildren()
  card.className = ''
  const fill = (cls, title, text) => {
    card.className = 'card ' + cls
    card.append(el('strong', title))
    if (text) card.append(el('div', text, 'text'))
  }
  if (t.status === 'waiting') {
    if (t.question) fill('ask', 'Вопрос от ' + t.asker + ' — ответьте ниже', t.question)
    else fill('wait', 'Задача ждёт вас', t.reason)
  } else if (t.status === 'proposed') {
    fill('ask', 'Задачу предложил ' + t.from, 'Одобрите её кнопкой вверху или отмените. Можно сначала написать, что поправить.')
  } else if (t.status === 'done') {
    const where = t.published ? (t.published.ref === 'main' ? 'Опубликовано в main · ' : 'Ветка ' + t.published.ref + ' · ') + t.published.sha : ''
    fill('done', t.mode === 'talk' ? 'Обсуждение закончено' : 'Готово', [t.result, where].filter(Boolean).join('\n'))
  } else if (t.status === 'cancelled') fill('wait', 'Задача отменена', '')
}

function renderLive() {
  const box = $('live')
  const live = S.live && T && S.live.task === T.id ? S.live : null
  const busy = !live && T && S.working === T.id
  if (!live && !busy) {
    box.replaceChildren()
    box.className = ''
    return
  }
  const sc = $('scroll')
  const follow = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 160
  box.className = 'live'
  const head = el('div', '', 'by')
  if (live) {
    head.append(el('div', ICON[live.agent], 'avatar ' + live.agent), el('strong', live.agent + ' работает'), el('time', clock(Date.now() - live.since)))
    const stop = el('button', '■ Остановить ход', 'danger')
    stop.onclick = () => act('stop')
    head.append(stop)
  } else head.append(el('div', '⚙', 'avatar'), el('strong', S.activity || 'Мастерская работает'))
  const feed = el('ul', '', 'feed')
  for (const f of (live?.feed || []).slice(-30)) feed.append(el('li', f.text, f.k))
  box.replaceChildren(head, feed)
  if (follow) sc.scrollTop = sc.scrollHeight
}

// ── Действия ───────────────────────────────────────────────────────────────

async function act(action) {
  if (!T) return
  if (action === 'cancel' && !confirm(`Отменить задачу №${T.id}? Работа по ней прекратится, ветка останется.`)) return
  try {
    await api('act', {id: T.id, action})
    notice('')
  } catch (e) {
    notice(e.message)
  }
  refresh()
}

async function send() {
  if (!T || posting) return
  const text = $('text').value.trim()
  if (!text) { $('text').focus(); return }
  posting = true
  $('send').disabled = true
  try {
    await api('say', {id: T.id, text, to: $('to').value})
    $('text').value = ''
    drafts[T.id] = ''
    notice('')
  } catch (e) {
    notice(e.message)
  } finally {
    posting = false
    refresh()
  }
}

function openNew() {
  $('nNote').textContent = ''
  $('newDlg').showModal()
  $('nTitle').focus()
}

$('send').onclick = send
$('text').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send() }
}
$('new').onclick = openNew
$('new2').onclick = openNew
$('nGo').onclick = async () => {
  try {
    const made = await api('task', {title: $('nTitle').value, text: $('nText').value, starter: $('nStarter').value, mode: $('nMode').value})
    $('nTitle').value = ''
    $('nText').value = ''
    $('newDlg').close()
    select(made.id)
    if (!S.settings.running) notice(START_HINT)
  } catch (e) {
    $('nNote').textContent = e.message
  }
}
$('run').onclick = async () => {
  try { await api('settings', {running: !S.settings.running}) } catch (e) { $('activity').textContent = e.message }
  refresh()
}
$('settings').onclick = () => {
  const s = S.settings
  for (const r of document.querySelectorAll('input[name=publish]')) r.checked = r.value === s.publish
  $('autonomy').checked = !!s.autonomy
  $('daily').value = s.dailyTurns
  $('maxOpen').textContent = S.info?.maxOpenTasks ?? 6
  $('paths').textContent = `Репозиторий: ${S.info?.repoUrl || '—'}\nДанные Мастерской: ${S.info?.data || '—'}`
  $('sNote').textContent = ''
  $('setDlg').showModal()
}
$('sGo').onclick = async () => {
  try {
    await api('settings', {
      publish: document.querySelector('input[name=publish]:checked')?.value || 'branch',
      autonomy: $('autonomy').checked,
      dailyTurns: Number($('daily').value),
    })
    $('setDlg').close()
    refresh()
  } catch (e) {
    $('sNote').textContent = e.message
  }
}
$('info').onclick = () => $('about').showModal()
$('menu').onclick = () => document.body.classList.add('open')
$('closeNav').onclick = () => document.body.classList.remove('open')
for (const b of document.querySelectorAll('.cancel')) b.onclick = () => b.closest('dialog').close()
window.addEventListener('hashchange', () => {
  const id = Number(location.hash.slice(1)) || 0
  if (id !== sel) select(id)
})

refresh()
setInterval(refresh, 1000)
