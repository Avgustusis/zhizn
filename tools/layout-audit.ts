/**
 * Проверка вёрстки карт (замечание Августа 29.11: на телефоне текст вылезает за рамку).
 * Рисует каждую карту колод теми же компонентами, что пробная партия (src/ui/Card.tsx): карту целиком и, если в ней
 * выбор, карту в ожидании ответа с кнопками вариантов. Пишет HTML; браузер на ширине телефона проверяет tools/layout-audit.cjs.
 *
 *   npx tsx tools/layout-audit.ts out.html  → затем  node tools/layout-audit.cjs out.html [ширина]
 *
 * Заодно печатает список карт с выбором, у которых варианты не удалось взять словами карты (под кнопкой — разбор эффекта).
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadContent } from '../src/data/content.ts'
import type { Node } from '../src/data/schema.ts'
import type { Option } from '../src/engine/types.ts'
import { CardPanel, OptionButton } from '../src/ui/Card.tsx'
import { optionWords } from '../src/ui/text.ts'

const content = loadContent()
const out = process.argv[2] ?? 'layout-audit.html'
const noop = () => {}
const blocks: string[] = []
const fallback: string[] = []

for (const [deck, cards] of Object.entries(content.decks)) {
  for (const card of cards) {
    const parts: ReturnType<typeof h>[] = [h(CardPanel, { id: card.id, deck, who: '№ 279255 «Рыбак Забытых Квитанций»', result: [], pending: false, onClose: noop })]
    const choose = (card.effect as Node[]).find((n) => 'choose' in n) as Extract<Node, { choose: unknown }> | undefined
    if (choose) {
      const options: Option[] = choose.choose.map((c, i) => ({ id: String(i), label: c.label, effect: c.then }))
      const ow = optionWords(card.src, options.map((o) => o.label))
      if (!ow.words.length) fallback.push(`${card.id} «${card.title}»: ${options.map((o) => o.label).join(' / ')}`)
      parts.push(h(CardPanel, { id: card.id, deck, who: '№ 279255 «Рыбак Забытых Квитанций»', result: [], pending: true, head: ow.head, onClose: noop }))
      parts.push(h('div', { className: 'ask' }, h('div', { className: 'options' }, options.map((o, i) => h(OptionButton, { key: o.id, o, market: false, words: ow.words[i], onPick: noop })))))
    }
    blocks.push(`<div class="audit" data-id="${card.id}">${renderToStaticMarkup(h('div', null, ...parts))}</div>`)
  }
}

const css = resolve('src/index.css')
writeFileSync(out, `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="file://${css}"><style>.audit{margin-bottom:12px}</style></head><body><main><section class="trial">${blocks.join('\n')}</section></main></body></html>`)
console.log(`карт: ${blocks.length}; с выбором без слов карты: ${fallback.length}`)
for (const f of fallback) console.log('  ' + f)
