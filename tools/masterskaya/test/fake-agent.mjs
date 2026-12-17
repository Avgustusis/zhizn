// Поддельный агент для проверок: берёт очередной шаг из плана FAKE_PLAN и отвечает
// в формате Claude Code (stream-json) или Codex (exec --json). Настоящие модели не вызываются.
import {readFileSync, writeFileSync, appendFileSync, existsSync, rmSync, mkdirSync} from 'node:fs'
import {dirname, join} from 'node:path'

const who = process.argv[2]
const planFile = process.env.FAKE_PLAN
const plan = JSON.parse(readFileSync(planFile, 'utf8'))
const counter = planFile + '.n'
const n = existsSync(counter) ? Number(readFileSync(counter, 'utf8')) : 0
writeFileSync(counter, String(n + 1))
const prompt = readFileSync(0, 'utf8')
appendFileSync(planFile + '.log', JSON.stringify({who, args: process.argv.slice(3), cwd: process.cwd(), prompt}) + '\n')

const step = plan[n] || {text: 'План кончился.\nКОМУ: Автор\nИТОГ: —\nЗАДАНИЕ: план кончился'}
const out = data => process.stdout.write(JSON.stringify(data) + '\n')
if (step.who && step.who !== who) {
  process.stderr.write(`ожидался ${step.who}, а вызван ${who}\n`)
  process.exit(3)
}
if (step.sleep) await new Promise(r => setTimeout(r, step.sleep))
for (const [file, text] of Object.entries(step.write || {})) {
  mkdirSync(dirname(join(process.cwd(), file)), {recursive: true})
  writeFileSync(join(process.cwd(), file), text)
}
for (const file of step.remove || []) rmSync(join(process.cwd(), file), {force: true})

if (step.fail) {
  if (who === 'Claude') out({type: 'result', subtype: 'error_during_execution', is_error: true, result: step.fail})
  else out({type: 'turn.failed', error: {message: step.fail}})
  process.exit(1)
}
if (who === 'Claude') {
  out({type: 'system', subtype: 'init', session_id: 'fake'})
  out({type: 'assistant', message: {content: [{type: 'tool_use', name: 'Bash', input: {command: 'npm run check'}}]}})
  out({type: 'assistant', message: {content: [{type: 'text', text: step.text}]}})
  out({type: 'result', subtype: 'success', is_error: false, result: step.text})
} else {
  out({type: 'thread.started', thread_id: 'fake'})
  out({type: 'item.started', item: {type: 'command_execution', command: 'npm run check'}})
  out({type: 'item.completed', item: {type: 'agent_message', text: step.text}})
  out({type: 'turn.completed', usage: {}})
}
