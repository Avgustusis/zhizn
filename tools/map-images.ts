/// <reference lib="dom" />
/**
 * Папка «Карты» в шкафу Бюро (Август, 10.12): три карты артефакта «Жизнь — книга правил и карты».
 *   npx tsx tools/map-images.ts <папка>
 * В папке на каждую карту — выгрузка HTML («<…> - Карта политико-экономическая.html», «… географо-антропологическая.html»,
 * «… историко-военная.html») или её исходник из артефакта (project/StartMap.dc.html, GeoMap.dc.html, BorderMap.dc.html —
 * его отдаёт read_file артефакта). Карты, которых в папке нет, не трогаются.
 *
 * Исходник .dc.html рисуется без среды артефакта: поле и легенда в нём — готовая разметка, а то, что среда по умолчанию
 * прячет (выделение места, фишки на карте), прячем сами. Проверено 17.12: отрисовка совпала с прежней картинкой везде,
 * кроме пунктов, которые соавтор поменял 16.12.
 *
 * Каждую карту снимает Chromium (Playwright) в её размере ×2: само поле карты — public/art/maps/<код>.webp, легенду из
 * боковой панели (без фишек, слоёв и окна «Место») — <код>-legend.webp. Справки Бюро по местам политико-экономической
 * карты (const PL в её исходнике: название, вид, страна, координаты на поле, заметка, факты) — reference/lore/places_ru.json.
 * WebP кодирует ffmpeg (libwebp).
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { MAPS } from '../src/ui/game/maps.ts'

const dir = process.argv[2]
if (!dir) { console.error('укажи папку с выгрузками карт'); process.exit(1) }
const files = readdirSync(dir)
const out = 'public/art/maps'
mkdirSync(out, { recursive: true })
const tmp = mkdtempSync(join(tmpdir(), 'maps-'))

/** Шаблон выгрузки (исходник страницы) и размер превью. */
function source(file: string): { tpl: string; w: number; h: number } {
  const html = readFileSync(file, 'utf8')
  const m = /<script type="__bundler\/template">([\s\S]*?)<\/script>/.exec(html)
  if (!m) throw new Error(`${file}: не выгрузка артефакта`)
  const tpl = JSON.parse(m[1]) as string
  const p = /"\$preview":\{"width":(\d+),"height":(\d+)\}/.exec(tpl.replace(/&quot;/g, '"'))
  return { tpl, w: p ? +p[1] : 1400, h: p ? +p[2] : 990 }
}

/** Исходник карты из артефакта (.dc.html): разметка как есть и размер превью из data-props. */
function dcSource(file: string): { tpl: string; w: number; h: number } {
  const tpl = readFileSync(file, 'utf8')
  const p = /"\$preview":\{"width":(\d+),"height":(\d+)\}/.exec(tpl)
  return { tpl, w: p ? +p[1] : 1400, h: p ? +p[2] : 990 }
}

/** Что в исходнике без среды артефакта показалось бы лишним: выделенное место и фишки на поле. */
const DC_HIDE = 'sc-if[value="{{hasSel}}"], sc-for[list="{{onMap}}"] { display: none !important }'

const webp = (png: string, dst: string, q: number) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', String(q), dst])

// Playwright стоит в системе, а не в проекте: нужные методы — своим типом.
interface Box { x: number; y: number; width: number; height: number }
interface Page {
  goto(url: string, o: { waitUntil: 'load' }): Promise<unknown>
  waitForTimeout(ms: number): Promise<void>
  evaluate<T>(fn: () => T): Promise<T>
  addStyleTag(o: { content: string }): Promise<unknown>
  screenshot(o: { path: string; clip: Box }): Promise<unknown>
}
interface Browser { newPage(o: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<Page>; close(): Promise<void> }
const require = createRequire(import.meta.url)
const { chromium } = require('playwright') as { chromium: { launch(): Promise<Browser> } }
const browser = await chromium.launch()

for (const map of MAPS) {
  const exported = files.find((f) => f.endsWith(`Карта ${map.file}.html`))
  const name = exported ?? files.find((f) => f === `${map.dc}.dc.html`)
  if (!name) {
    console.log(`${map.code}: нет ни выгрузки «Карта ${map.file}.html», ни исходника ${map.dc}.dc.html — не трогаю`)
    continue
  }
  const file = resolve(dir, name)
  const { tpl, w, h } = exported ? source(file) : dcSource(file)
  if (map.places) {
    const pl = /const PL = (\{[\s\S]*?\});\n/.exec(tpl)
    if (!pl) throw new Error(`${name}: нет справок (const PL)`)
    writeFileSync('reference/lore/places_ru.json', JSON.stringify(JSON.parse(pl[1]), null, 1) + '\n')
  }
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  await page.goto('file://' + file, { waitUntil: 'load' })
  if (!exported) await page.addStyleTag({ content: DC_HIDE })
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.waitForTimeout(2500)
  // Панель справа: прячем то, что нужно только за столом (фишки, место, слои), остальное поджимаем вверх.
  const geo = await page.evaluate(() => {
    const W = window.innerWidth, H = window.innerHeight
    const panel = [...document.querySelectorAll('div')].find((d) => { const r = d.getBoundingClientRect(); return r.left > W * 0.6 && r.right >= W - 1 && r.height >= H * 0.95 })
    if (!panel) return { mapW: W, legend: null as null | { x: number; y: number; width: number; height: number } }
    const HIDE = ['ФИШКИ ИГРОКОВ', 'МЕСТО', 'СЛОИ']
    for (const sec of [...panel.children] as HTMLElement[]) {
      const label = (sec.firstElementChild?.textContent ?? '').trim().toUpperCase()
      if (HIDE.some((x) => label.startsWith(x))) sec.style.display = 'none'
      else sec.style.marginTop = '14px'
    }
    const kids = ([...panel.children] as HTMLElement[]).filter((k) => k.style.display !== 'none')
    const top = Math.min(...kids.map((k) => k.getBoundingClientRect().top)), bottom = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom))
    const r = panel.getBoundingClientRect()
    return { mapW: Math.round(r.left), legend: { x: Math.round(r.left), y: Math.max(0, Math.round(top) - 14), width: Math.round(r.width), height: Math.round(bottom - top) + 28 } }
  })
  const png = join(tmp, `${map.code}.png`)
  await page.screenshot({ path: png, clip: { x: 0, y: 0, width: geo.mapW, height: h } })
  webp(png, join(out, `${map.code}.webp`), 80)
  if (geo.legend && map.legend) {
    const lpng = join(tmp, `${map.code}-legend.png`)
    await page.screenshot({ path: lpng, clip: geo.legend })
    webp(lpng, join(out, `${map.code}-legend.webp`), 85)
  }
  console.log(`${map.code}: поле ${geo.mapW}×${h}${geo.legend && map.legend ? `, легенда ${geo.legend.width}×${geo.legend.height}` : ''}`)
}
await browser.close()
rmSync(tmp, { recursive: true, force: true })
