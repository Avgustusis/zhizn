// Проверка вёрстки карт в браузере на ширине телефона: что вылезает за рамку карты или кнопки варианта.
//   node tools/layout-audit.cjs out.html [ширина=360]
const { chromium } = require('playwright')
const { resolve } = require('node:path');
(async () => {
  const file = resolve(process.argv[2] ?? 'layout-audit.html')
  const width = Number(process.argv[3] ?? 360)
  const b = await chromium.launch()
  const pg = await b.newPage({ viewport: { width, height: 800 } })
  await pg.goto('file://' + file)
  const bad = await pg.evaluate(() => {
    const out = []
    for (const a of document.querySelectorAll('.audit')) {
      const frames = a.querySelectorAll('.cardpanel, .option button, .ask')
      const hits = new Set()
      for (const f of frames) {
        const fr = f.getBoundingClientRect()
        for (const el of f.querySelectorAll('*')) {
          const r = el.getBoundingClientRect()
          if (r.width && r.right > fr.right + 1) hits.add((el.textContent || '').trim().slice(0, 60))
        }
      }
      if (document.documentElement.scrollWidth > window.innerWidth + 1 && !out.length) out.push({ id: 'страница', text: ['вся страница шире экрана'] })
      if (hits.size) out.push({ id: a.dataset.id, text: [...hits].slice(0, 3) })
    }
    return out
  })
  console.log(`ширина ${width}: вылезает в ${bad.length} картах`)
  for (const x of bad.slice(0, 60)) console.log(`  ${x.id}: ${x.text.join(' | ')}`)
  await b.close()
})()
