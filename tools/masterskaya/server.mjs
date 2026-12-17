// Мастерская 2 — точка входа: node server.mjs [--open] [--port N] [--data папка]
import {spawn} from 'node:child_process'
import {join, dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {loadConfig} from './config.mjs'
import {Workshop} from './core.mjs'
import {serve} from './http.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const arg = name => {
  const i = process.argv.indexOf(name)
  return i > 0 ? process.argv[i + 1] : undefined
}
const dataDir = resolve(arg('--data') || join(root, 'local'))
const cfg = loadConfig(dataDir)
const port = Number(arg('--port') ?? cfg.port)
const open = process.argv.includes('--open')

function openPage(url) {
  const [exe, ...args] = process.platform === 'win32' ? ['explorer.exe', url]
    : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url]
  spawn(exe, args, {stdio: 'ignore', windowsHide: true, detached: true}).on('error', () => {}).unref()
}

const ws = new Workshop(dataDir, cfg)
let started
try {
  started = await serve(ws, port)
} catch (e) {
  if (e.code !== 'EADDRINUSE') throw e
  const url = `http://127.0.0.1:${port}/`
  console.log(`Мастерская уже запущена: ${url}`)
  if (open) openPage(url)
  process.exit(0)
}
console.log(`Мастерская 2 · ${started.origin}/ · данные: ${dataDir}`)
console.log('Окно не закрывайте, пока Мастерская нужна. Выход — Ctrl+C.')
for (const [agent, ok] of Object.entries(ws.installed)) if (!ok) console.log(`Внимание: ${agent} не найден — см. README, раздел «Если что-то не так».`)
if (open) openPage(started.origin + '/')

const bye = () => {
  ws.close()
  started.server.close()
  process.exit(0)
}
process.on('SIGINT', bye)
process.on('SIGTERM', bye)
ws.run()
