/**
 * Статьи «Вестника Академии» письмами семи культур (Август, 10.12; записка соавтора 10.12, п. 4).
 *   npx tsx tools/vestnik-scripts.ts <папка вывода>
 * Вход — reference/lore/vestnik_ru.md (снимок статей), знаки — src/data/scripts.json, набор — src/ui/game/typeset.ts.
 * Поле страницы 518 × 660 px. Два набора: «одна страница» (самый крупный кегль, при котором статья встаёт на одну
 * страницу) и «две страницы» (самый крупный — на две). На каждую страницу — SVG и PNG 1036 × 1320 (2×) с прозрачным фоном.
 * Рядом — index.html (все страницы с русским текстом для сверки) и README.txt для соавтора. PNG снимает Chromium (Playwright).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { Scripts } from '../src/ui/game/script.ts'
import { fitUnit, pageSvg, parseArticles, typeset, wordsOf, type Article, type Layout } from '../src/ui/game/typeset.ts'

const out = process.argv[2]
if (!out) { console.error('укажи папку вывода'); process.exit(1) }
const W = 518, H = 660
const INK = '#22211f'
/** Цвет культуры — как на страницах журнала (--acc). */
const ACCENT: Record<string, string> = { 'Сарды': '#2E93AE', 'Эшвины': '#8A6418', 'Карвенцы': '#7B5EA7', 'Олейцы': '#2F6FA8', 'Тамирцы': '#34497A', 'Хаддры': '#C25A1E', 'Веллийцы': '#B0306A' }
const GEN: Record<string, string> = { 'Сарды': 'сардов', 'Эшвины': 'эшвинов', 'Карвенцы': 'карвенцев', 'Олейцы': 'олейцев', 'Тамирцы': 'тамирцев', 'Хаддры': 'хаддров', 'Веллийцы': 'веллийцев' }

const scripts = JSON.parse(readFileSync('src/data/scripts.json', 'utf8')) as Scripts
const md = readFileSync('reference/lore/vestnik_ru.md', 'utf8')
const articles = parseArticles(md)
if (articles.length !== 7) throw new Error(`статей ${articles.length}, ждали 7`)

interface Set { name: string; dir: string; pages: number }
const SETS: Set[] = [{ name: 'одна страница', dir: '1 страница', pages: 1 }, { name: 'две страницы', dir: '2 страницы', pages: 2 }]

const results: { a: Article; n: number; set: Set; lay: Layout; files: string[] }[] = []
for (const set of SETS) mkdirSync(join(out, set.dir), { recursive: true })
articles.forEach((a, i) => {
  for (const set of SETS) {
    const unit = fitUnit(scripts, a, set.pages, W, H)
    const lay = typeset(scripts, a, unit, W, H)
    const files: string[] = []
    lay.pages.forEach((p, k) => {
      const base = `${String(i + 1).padStart(2, '0')} ${a.culture}${lay.pages.length > 1 ? ` — ${k + 1}` : ''}`
      writeFileSync(join(out, set.dir, `${base}.svg`), pageSvg(p, W, H, INK, ACCENT[a.culture]))
      files.push(join(set.dir, base))
    })
    results.push({ a, n: i + 1, set, lay, files })
  }
})

// PNG 2× с прозрачным фоном — снимком Chromium.
const require = createRequire(import.meta.url)
// Playwright стоит в системе, а не в проекте: нужные методы — своим типом.
interface Shot { setContent(html: string): Promise<void>; screenshot(o: { path: string; omitBackground: boolean; clip: { x: number; y: number; width: number; height: number } }): Promise<unknown> }
interface Browser { newPage(o: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<Shot>; close(): Promise<void> }
const { chromium } = require('playwright') as { chromium: { launch(): Promise<Browser> } }
const browser = await chromium.launch()
const pg = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
for (const r of results) {
  for (const f of r.files) {
    const svg = readFileSync(join(out, `${f}.svg`), 'utf8')
    await pg.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`)
    await pg.screenshot({ path: join(out, `${f}.png`), omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } })
  }
}
await browser.close()

// Сводка: кегль — высота строки (колонки) основного текста в px на странице 518 × 660.
const letters = (a: Article) => a.blocks.reduce((n, b) => n + wordsOf(b.text).join('').length, 0)
const row = (r: (typeof results)[number]) => `${r.lay.unit.toFixed(1)} px на знак`
const table = articles.map((a, i) => {
  const one = results.find((r) => r.a === a && r.set.pages === 1)!
  const two = results.find((r) => r.a === a && r.set.pages === 2)!
  return { n: i + 1, a, one, two, letters: letters(a) }
})

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Вестник Академии — статьи письмами семи культур</title>
<style>
body{margin:0;padding:32px;background:#e9e4d6;font:15px/1.45 'PT Serif',Georgia,serif;color:#22211f}
h1{font-size:24px;margin:0 0 6px} h2{font-size:20px;margin:36px 0 8px} h3{font:600 12px ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:#6a665e;margin:18px 0 8px}
table{border-collapse:collapse;margin:12px 0} td,th{border:1px solid #b5ab96;padding:4px 8px;text-align:left;font-size:13px}
.row{display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start}
.pg{background:#EEE8D8;box-shadow:0 1px 4px rgba(0,0,0,.2);padding:0;line-height:0}
.pg svg{display:block}
.ru{max-width:420px;font-size:13px;line-height:1.4} .ru b{color:var(--acc)} .ru p{margin:0 0 6px}
.note{max-width:900px}
</style></head><body>
<h1>Вестник Академии · спецвыпуск — статьи письмами семи культур</h1>
<p class="note">Поле страницы 518 × 660 px. Два набора: «одна страница» — самый крупный кегль, при котором статья встаёт на одну страницу; «две страницы» — самый крупный на две. Файлы: SVG и PNG 1036 × 1320 (2×), фон прозрачный (здесь подложен цвет страницы журнала). Знаки — из «Азбуки семи письменностей», слово собрано её правилами.</p>
<table><tr><th>№</th><th>Культура</th><th>Букв</th><th>1 страница — кегль</th><th>2 страницы — кегль</th></tr>
${table.map((t) => `<tr><td>${t.n}</td><td>${t.a.culture}</td><td>${t.letters}</td><td>${row(t.one)}</td><td>${row(t.two)}</td></tr>`).join('')}</table>
${table.map((t) => `<h2 style="--acc:${ACCENT[t.a.culture]}">${t.n}. ${t.a.culture} — письмом ${GEN[t.a.culture]}</h2>
<div class="row"><div class="ru" style="--acc:${ACCENT[t.a.culture]}">${t.a.blocks.map((b) => b.kind === 'абзац' || b.kind === 'вводка' ? `<p>${esc(b.text)}</p>` : `<p><b>${esc(b.text)}</b></p>`).join('')}</div></div>
${[t.one, t.two].map((r) => `<h3>${r.set.name} · ${row(r)}</h3><div class="row">${r.files.map((f) => `<div class="pg">${readFileSync(join(out, `${f}.svg`), 'utf8')}</div>`).join('')}</div>`).join('')}`).join('')}
</body></html>`
writeFileSync(join(out, 'index.html'), html)

const readme = `Вестник Академии · спецвыпуск «Народы Обитаемых земель» — статьи письмами семи культур
Набрано программой перевода на письмо (игра «Жизнь», ${new Date().toISOString().slice(0, 10)}).

Поле страницы: 518 × 660 px. Каждая страница — SVG (518 × 660) и PNG 1036 × 1320 (2×), фон прозрачный.
Папка «1 страница» — статья целиком на одной странице (кегль мельче).
Папка «2 страницы» — статья на двух страницах (кегль крупнее); файлы «— 1» и «— 2».
index.html — все страницы рядом с русским текстом, для сверки.

Кегль (пикселей на знак основного текста):
${table.map((t) => `  ${t.n}. ${t.a.culture.padEnd(9)} одна страница — ${t.one.lay.unit.toFixed(1)}, две страницы — ${t.two.lay.unit.toFixed(1)}`).join('\n')}

Как набрано:
  • Статья целиком: название, подзаголовок, вводка, разделы.
  • Заглавных букв, знаков препинания и цифр в письменностях нет; дефис не пишут — «очки-щели» набраны двумя словами.
  • Название — крупнее, название и заголовки разделов — цветом культуры (как на страницах журнала), остальное — #22211f.
  • Каждый блок — с новой строки (у Веллийцев и Хаддров — с новой колонки).
  • Карвенцы, Тамирцы, Олейцы, Сарды — строками слева направо; Эшвины — строками справа налево (строка прижата вправо).
  • Веллийцы и Хаддры — сверху вниз: слова в колонке друг под другом (у Хаддров пробел — разрыв хребта),
    колонки справа налево. «Азбука» описывает одно слово; для длинного текста так решено при наборе.
`
writeFileSync(join(out, 'README.txt'), readme)
console.log(readme)
