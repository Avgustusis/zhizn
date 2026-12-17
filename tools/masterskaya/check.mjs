// Проверки Мастерской: node --test check.mjs
// Настоящие модели не вызываются: вместо Claude и Codex — test/fake-agent.mjs, вместо GitHub — локальный репозиторий.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, writeFileSync, readFileSync, existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {parseTurn, buildPrompt, addressee} from './protocol.mjs'
import {argsOf} from './agents.mjs'
import {DEFAULTS} from './config.mjs'
import {Workshop} from './core.mjs'
import {serve} from './http.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const fake = join(here, 'test', 'fake-agent.mjs')
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...args], {cwd, encoding: 'utf8'})
const show = (origin, path, ref = 'main') => execFileSync('git', ['--git-dir', origin, 'show', `${ref}:${path}`], {encoding: 'utf8'})
const say = (to, summary, next, body = 'Сделано.') => `${body}\n\nКОМУ: ${to}\nИТОГ: ${summary}\nЗАДАНИЕ: ${next}`

// Стенд: «GitHub» (голый репозиторий), план ответов поддельных агентов и Мастерская над ними.
function bench(plan, settings = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ms2-'))
  const origin = join(dir, 'origin.git'), seed = join(dir, 'seed')
  git(dir, 'init', '--quiet', '--bare', '--initial-branch=main', origin)
  git(dir, 'clone', '--quiet', origin, seed)
  writeFileSync(join(seed, 'package.json'), '{"name":"t","private":true}\n')
  writeFileSync(join(seed, 'check.js'), "if (require('fs').existsSync('bad.txt')) { console.error('bad.txt мешает'); process.exit(1) }\n")
  writeFileSync(join(seed, 'shared.txt'), 'основа\n')
  git(seed, 'add', '-A')
  git(seed, 'commit', '--quiet', '-m', 'seed')
  git(seed, 'push', '--quiet', 'origin', 'HEAD:main')
  const planFile = join(dir, 'plan.json')
  writeFileSync(planFile, JSON.stringify(plan))
  const installs = join(dir, 'installs')
  const cfg = {
    ...DEFAULTS, repoUrl: origin, coolMinutes: 0,
    claude: [process.execPath, fake, 'Claude'], codex: [process.execPath, fake, 'Codex'],
    install: [process.execPath, '-e', `require('fs').appendFileSync(${JSON.stringify(installs)}, 'x')`],
    check: [process.execPath, 'check.js'],
    agentEnv: {FAKE_PLAN: planFile},
  }
  const ws = new Workshop(join(dir, 'data'), cfg)
  ws.setSettings({running: true, ...settings})
  const calls = () => existsSync(planFile + '.log')
    ? readFileSync(planFile + '.log', 'utf8').trim().split('\n').map(line => JSON.parse(line)) : []
  const installed = () => (existsSync(installs) ? readFileSync(installs, 'utf8').length : 0)
  return {dir, origin, seed, ws, calls, installed}
}

async function drive(ws, limit = 40) {
  for (let i = 0; i < limit; i++) if (!(await ws.step())) return i
  throw new Error('Мастерская не остановилась')
}

// ── Протокол ──────────────────────────────────────────────────────────────

test('блок хода читается и в простом виде, и с разметкой', () => {
  assert.deepEqual(parseTurn('Текст\nКОМУ: Codex\nИТОГ: сделал\nЗАДАНИЕ: проверь\nи запусти тесты'),
    {to: 'Codex', summary: 'сделал', next: 'проверь\nи запусти тесты', newTasks: []})
  const marked = parseTurn('```\n**КОМУ:** Готово\n**ИТОГ:** проверил\n- **ЗАДАНИЕ**: всё хорошо\n```')
  assert.equal(marked.to, 'Готово')
  assert.equal(marked.summary, 'проверил')
  assert.equal(marked.next, 'всё хорошо')
  assert.equal(parseTurn('кому: автору\nитог: вопрос\nзадание: какой цвет?').to, 'Автор')
})

test('берётся последний блок, шаблон без выбора не принимается', () => {
  const twice = parseTurn('КОМУ: Claude\nИТОГ: старое\n\nпотом передумал\nКОМУ: Codex\nИТОГ: новое\nЗАДАНИЕ: проверь')
  assert.equal(twice.to, 'Codex')
  assert.equal(twice.summary, 'новое')
  assert.equal(addressee('Codex / Claude / Автор / Готово'), 'Готово')
  assert.equal(addressee('Codex / Claude'), null)
  assert.equal(parseTurn('Без блока вовсе').to, null)
})

test('новые задачи из строк НОВАЯ ЗАДАЧА', () => {
  const p = parseTurn('НОВАЯ ЗАДАЧА: Шрифт меню — заменить на PT Sans\nНОВАЯ ЗАДАЧА: Опечатка\nКОМУ: Готово\nИТОГ: ок\nЗАДАНИЕ: —')
  assert.deepEqual(p.newTasks, [{title: 'Шрифт меню', text: 'заменить на PT Sans'}, {title: 'Опечатка', text: ''}])
})

test('запрос агенту: правила, задача, новое от автора и блок в конце', () => {
  const task = {
    id: 7, title: 'Кнопка', text: 'Сделай кнопку', mode: 'work', from: 'Автор', assignment: 'Codex передал тебе: доделай',
    messages: [
      {who: 'Автор', kind: 'task', text: 'Сделай кнопку'},
      {who: 'Claude', text: 'длинный ответ', summary: 'начал', to: 'Codex', task: 'доделай', changed: true, files: '1 file changed'},
      {who: 'Автор', text: 'Кнопка синяя!'},
    ],
  }
  const prompt = buildPrompt({task, agent: 'Codex', branch: 'ms/007', stat: ' a.txt | 1 +'})
  assert.match(prompt, /Ты — Codex/)
  assert.match(prompt, /CLAUDE\.md/)
  assert.match(prompt, /\[Claude → Codex, правки: 1 file changed\] Итог: начал/)
  assert.match(prompt, /Последний ответ Claude целиком:\nдлинный ответ/)
  assert.match(prompt, /Новое от автора[^\n]*\nКнопка синяя!/)
  assert.match(prompt, /Сейчас твой ход\nCodex передал тебе: доделай/)
  assert.ok(prompt.trimEnd().endsWith('НОВАЯ ЗАДАЧА: название — что сделать'))
})

test('ключи запуска: работа — правки разрешены, обсуждение — только чтение', () => {
  const claudeWork = argsOf('Claude', 'work', DEFAULTS).join(' ')
  assert.match(claudeWork, /--permission-mode acceptEdits/)
  assert.match(claudeWork, /--permission-prompts none/)
  assert.match(claudeWork, /Bash\(npm run \*\)/)
  assert.match(claudeWork, /--disallowedTools .*Bash\(git push \*\)/)
  const claudeTalk = argsOf('Claude', 'talk', DEFAULTS)
  assert.ok(claudeTalk.includes('dontAsk'))
  assert.ok(!claudeTalk.slice(claudeTalk.indexOf('--allowedTools')).includes('Edit'))
  assert.deepEqual(argsOf('Codex', 'work', DEFAULTS).slice(0, 6), ['exec', '--json', '--skip-git-repo-check', '--ephemeral', '-s', 'workspace-write'])
  assert.ok(argsOf('Codex', 'talk', DEFAULTS).includes('read-only'))
})

// ── Работа целиком ───────────────────────────────────────────────────────

test('Claude делает, Codex принимает, работа уходит в main', async () => {
  const b = bench([
    {who: 'Claude', write: {'a.txt': 'привет\n'}, text: say('Codex', 'создал a.txt', 'проверь')},
    {who: 'Codex', text: say('**Готово**', 'проверил', 'a.txt на месте')},
  ], {publish: 'main'})
  const t = b.ws.addTask({title: 'Файл', text: 'создай a.txt', starter: 'Claude'})
  await drive(b.ws)
  assert.equal(t.status, 'done', t.reason)
  assert.equal(show(b.origin, 'a.txt'), 'привет\n')
  assert.match(execFileSync('git', ['--git-dir', b.origin, 'log', '--format=%an|%s', 'main'], {encoding: 'utf8'}), /Мастерская · Claude\|Claude: создал a\.txt/)
  assert.ok(!existsSync(b.ws.wt(t)), 'рабочая папка убрана')
  assert.equal(b.installed(), 1)
  const [c, x] = b.calls()
  assert.equal(c.cwd, b.ws.wt(t))
  assert.match(x.prompt, /Claude передал тебе: проверь/)
  assert.match(x.args.join(' '), /workspace-write/)
  assert.equal(t.result, 'a.txt на месте')
  assert.deepEqual(t.published.ref, 'main')
})

test('свою работу не принять: «Готово» от автора правок уходит коллеге', async () => {
  const b = bench([
    {who: 'Codex', write: {'b.txt': 'b\n'}, text: say('Готово', 'сделал b.txt', 'всё')},
    {who: 'Claude', text: say('Готово', 'проверил', 'принято')},
  ])
  const t = b.ws.addTask({title: 'Б', text: 'b.txt', starter: 'Codex'})
  await drive(b.ws)
  assert.equal(t.status, 'done', t.reason)
  assert.match(b.calls()[1].prompt, /Codex закончил правки и хочет сдать работу/)
  assert.equal(show(b.origin, 'b.txt', 'ms/001'), 'b\n')
  assert.throws(() => show(b.origin, 'b.txt'), 'в main не попало: публикация в ветку')
})

test('вопрос автору: задача ждёт, ответ уходит спросившему', async () => {
  const b = bench([
    {who: 'Claude', text: say('Автор', 'нужен цвет', 'Какого цвета кнопка?')},
    {who: 'Claude', write: {'color.txt': 'синий\n'}, text: say('Codex', 'покрасил', 'проверь')},
    {who: 'Codex', text: say('Готово', 'ок', 'кнопка синяя')},
  ])
  const t = b.ws.addTask({title: 'Цвет', text: 'покрась', starter: 'Claude'})
  await drive(b.ws)
  assert.equal(t.status, 'waiting')
  assert.equal(t.question, 'Какого цвета кнопка?')
  b.ws.say(t.id, 'Синий')
  await drive(b.ws)
  assert.equal(t.status, 'done', t.reason)
  assert.match(b.calls()[1].prompt, /Новое от автора[^\n]*\nСиний/)
})

test('«Продолжить» без ответа: агент решает сам или откладывает вопрос', async () => {
  const b = bench([
    {who: 'Codex', text: say('Автор', 'нужен шрифт', 'Какой шрифт?')},
    {who: 'Codex', text: say('Готово', 'выбрал сам', 'PT Sans, как в игре')},
  ])
  const t = b.ws.addTask({title: 'Шрифт', text: 'x', starter: 'Codex', mode: 'talk'})
  await drive(b.ws)
  await b.ws.act(t.id, 'resume')
  assert.equal(t.question, '')
  await drive(b.ws)
  assert.equal(t.status, 'done')
  assert.match(b.calls()[1].prompt, /не ответив на твой вопрос/)
})

test('упавшая проверка возвращает работу автору правок', async () => {
  const b = bench([
    {who: 'Claude', write: {'bad.txt': 'x'}, text: say('Codex', 'сделал', 'проверь')},
    {who: 'Codex', text: say('Готово', 'вроде ок', 'принято')},
    {who: 'Claude', remove: ['bad.txt'], text: say('Codex', 'убрал bad.txt', 'проверь ещё раз')},
    {who: 'Codex', text: say('Готово', 'теперь ок', 'принято')},
  ], {publish: 'main'})
  const t = b.ws.addTask({title: 'Проверка', text: 'x', starter: 'Claude'})
  await drive(b.ws)
  assert.equal(t.status, 'done', t.reason)
  assert.match(b.calls()[2].prompt, /проверка не прошла[\s\S]*bad\.txt мешает/)
})

test('конфликт с main разрешает тот, кто правил', async () => {
  const b = bench([
    {who: 'Claude', write: {'shared.txt': 'от Claude\n'}, text: say('Codex', 'поправил shared', 'проверь')},
    {who: 'Codex', text: say('Готово', 'ок', 'принято')},
    {who: 'Claude', write: {'shared.txt': 'от Claude и от автора\n'}, text: say('Codex', 'разрешил конфликт', 'проверь слияние')},
    {who: 'Codex', text: say('Готово', 'ок', 'принято')},
  ], {publish: 'main'})
  const t = b.ws.addTask({title: 'Конфликт', text: 'x', starter: 'Claude'})
  await b.ws.step() // подготовка
  await b.ws.step() // ход Claude
  writeFileSync(join(b.seed, 'shared.txt'), 'от автора\n')
  git(b.seed, 'commit', '--quiet', '-am', 'чужая правка')
  git(b.seed, 'push', '--quiet', 'origin', 'HEAD:main')
  await drive(b.ws)
  assert.equal(t.status, 'done', t.reason)
  assert.match(b.calls()[2].prompt, /конфликте в файлах:\n- shared\.txt/)
  assert.equal(show(b.origin, 'shared.txt'), 'от Claude и от автора\n')
})

test('сбой агента: отдых, повтор, после трёх — ждёт автора', async () => {
  const b = bench([{who: 'Claude', fail: 'лимит'}, {who: 'Claude', fail: 'лимит'}, {who: 'Claude', fail: 'лимит'}])
  const t = b.ws.addTask({title: 'Сбой', text: 'x', starter: 'Claude'})
  await drive(b.ws)
  assert.equal(t.status, 'waiting')
  assert.equal(t.failures, 3)
  assert.match(t.messages.at(-1).text, /лимит/)
})

test('обсуждение: без установки пакетов, только чтение, «Готово» закрывает', async () => {
  const b = bench([{who: 'Codex', text: say('Готово', 'обсудили', 'Итог для автора: всё ясно')}])
  const t = b.ws.addTask({title: 'Вопрос', text: 'что думаешь?', starter: 'Codex', mode: 'talk'})
  await drive(b.ws)
  assert.equal(t.status, 'done')
  assert.equal(t.result, 'Итог для автора: всё ясно')
  assert.equal(b.installed(), 0)
  assert.ok(b.calls()[0].args.includes('read-only'))
})

test('без блока: правки уходят коллеге, пустой ход — автору', async () => {
  const b = bench([
    {who: 'Claude', write: {'c.txt': 'c'}, text: 'Сделал, а блок забыл.'},
    {who: 'Codex', text: 'Посмотрел, а блок забыл.'},
  ])
  const t = b.ws.addTask({title: 'Забывчивые', text: 'x', starter: 'Claude'})
  await drive(b.ws)
  assert.equal(t.status, 'waiting')
  assert.equal(b.calls()[1].who, 'Codex')
  assert.match(b.calls()[1].prompt, /Claude закончил правки/)
})

test('предложенная задача ждёт одобрения, с автономией — сразу в очереди', async () => {
  const b = bench([{who: 'Codex', text: 'НОВАЯ ЗАДАЧА: Шрифт — заменить\n' + say('Готово', 'ок', 'всё')}])
  b.ws.addTask({title: 'Обсуждение', text: 'x', starter: 'Codex', mode: 'talk'})
  await drive(b.ws)
  const proposed = b.ws.board.tasks[1]
  assert.equal(proposed.status, 'proposed')
  assert.equal(proposed.from, 'Codex')
  b.ws.say(proposed.id, 'Только в меню Бюро', 'Claude')
  assert.equal(proposed.status, 'proposed', 'поправка не одобряет задачу')
  assert.equal(proposed.next, 'Claude')
  b.ws.setSettings({autonomy: true})
  b.ws.propose({title: 'Ещё', text: ''}, 'Claude', b.ws.board.tasks[0])
  assert.equal(b.ws.board.tasks[2].status, 'active')
})

test('лимит ходов останавливает перекидывание', async () => {
  const ping = i => ({who: i % 2 ? 'Codex' : 'Claude', text: say(i % 2 ? 'Claude' : 'Codex', 'ход ' + i, 'дальше')})
  const b = bench(Array.from({length: 20}, (_, i) => ping(i)))
  b.ws.cfg.taskTurns = 4
  const t = b.ws.addTask({title: 'Пинг-понг', text: 'x', starter: 'Claude', mode: 'talk'})
  await drive(b.ws)
  assert.equal(t.status, 'waiting')
  assert.equal(t.turns, 4)
  await b.ws.act(t.id, 'resume')
  assert.equal(t.turnLimit, 10)
})

test('остановка хода и отмена задачи', async () => {
  const b = bench([{who: 'Claude', sleep: 3000, write: {'slow.txt': 's'}, text: say('Codex', 'долго', 'x')}])
  const t = b.ws.addTask({title: 'Долгая', text: 'x', starter: 'Claude'})
  await b.ws.step()
  const running = b.ws.step()
  while (!b.ws.current) await new Promise(r => setTimeout(r, 20))
  await b.ws.act(t.id, 'stop')
  await running
  assert.equal(t.status, 'waiting')
  assert.match(t.messages.at(-1).text, /ход не завершён — Ход остановлен/)
  await b.ws.act(t.id, 'cancel')
  assert.equal(t.status, 'cancelled')
  assert.ok(!existsSync(b.ws.wt(t)))
})

// ── Страница ──────────────────────────────────────────────────────────────

test('сервер отвечает только своей странице', async () => {
  const b = bench([])
  const {server, origin} = await serve(b.ws, 0)
  try {
    const page = await fetch(origin + '/')
    assert.equal(page.status, 200)
    assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/)
    assert.equal((await fetch(origin + '/state')).status, 400)
    assert.equal((await fetch(origin + '/state', {headers: {'x-workshop': '1', origin: 'https://example.org'}})).status, 403)
    const headers = {'x-workshop': '1', origin, 'content-type': 'application/json'}
    assert.equal((await fetch(origin + '/say', {method: 'POST', headers: {'x-workshop': '1', 'content-type': 'application/json'}, body: '{}'})).status, 400)
    const made = await fetch(origin + '/task', {method: 'POST', headers, body: JSON.stringify({title: 'Т', text: 'x', starter: 'Codex', mode: 'talk', from: 'Claude'})})
    assert.equal(made.status, 200)
    const state = await (await fetch(origin + '/state', {headers: {'x-workshop': '1'}})).json()
    assert.equal(state.tasks[0].title, 'Т')
    assert.equal(state.tasks[0].from, 'Автор')
    const same = await (await fetch(origin + '/state?v=' + state.version, {headers: {'x-workshop': '1'}})).json()
    assert.deepEqual(same, {})
  } finally {
    server.close()
  }
})
