// Страница Мастерской и её запросы. Слушает только этот компьютер (127.0.0.1).
import http from 'node:http'
import {readFileSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const ui = join(dirname(fileURLToPath(import.meta.url)), 'ui')
const ASSETS = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
}

async function body(req) {
  let raw = ''
  req.setEncoding('utf8')
  for await (const part of req) {
    raw += part
    if (raw.length > 200000) throw new Error('Слишком длинный запрос.')
  }
  return raw ? JSON.parse(raw) : {}
}

export function serve(ws, port, host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    let address = ''
    const server = http.createServer(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Referrer-Policy', 'no-referrer')
      const origin = 'http://' + address
      // Чужие сайты в браузере не должны дотянуться до Мастерской.
      const site = req.headers['sec-fetch-site']
      if (req.headers.host !== address || (req.headers.origin && req.headers.origin !== origin) ||
        !(site === undefined || site === 'same-origin' || site === 'none')) {
        res.writeHead(403)
        res.end()
        return
      }
      const json = (data, code = 200) => {
        res.statusCode = code
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify(data))
      }
      try {
        const url = new URL(req.url, origin)
        if (req.method === 'GET' && Object.hasOwn(ASSETS, url.pathname)) {
          const [name, type] = ASSETS[url.pathname]
          res.setHeader('Content-Type', type + '; charset=utf-8')
          res.end(readFileSync(join(ui, name)))
          return
        }
        if (req.headers['x-workshop'] !== '1') throw new Error('Нужна страница Мастерской.')
        if (req.method === 'GET') {
          if (url.pathname === '/state') return json(url.searchParams.get('v') === String(ws.version) ? {} : ws.state())
          if (url.pathname === '/task') return json(ws.task(url.searchParams.get('id')))
          throw new Error('Нет такого адреса.')
        }
        if (req.method !== 'POST' || req.headers.origin !== origin) throw new Error('Нет доступа.')
        const data = await body(req)
        if (url.pathname === '/task') return json({id: ws.addTask(data).id})
        if (url.pathname === '/say') { ws.say(data.id, data.text, data.to); return json({}) }
        if (url.pathname === '/act') { await ws.act(data.id, data.action); return json({}) }
        if (url.pathname === '/settings') { ws.setSettings(data); return json({}) }
        throw new Error('Нет такого адреса.')
      } catch (e) {
        json({error: String(e?.message || e).slice(0, 400)}, 400)
      }
    })
    server.on('error', reject)
    server.listen(port, host, () => {
      address = `${host}:${server.address().port}`
      resolve({server, origin: 'http://' + address})
    })
  })
}
