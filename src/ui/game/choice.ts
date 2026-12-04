/** Выбор в бланке (этап 5в-2): галочка и печать «Принято». Отдельно от листов — им пользуются и бланк вопроса, и рынок (City.tsx). */
import { useState } from 'react'

/** Выбор галочкой и печатью: отметку можно переставить, пока не поставлена печать; ответ — когда печать легла. */
export function useChoice(onAnswer: (id: string) => void, nowDelay = 200) {
  const [sel, setSel] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const choose = (id: string | null) => { if (!done) setSel(id) }
  const confirm = () => {
    if (!sel || done) return
    setDone(true)
    window.setTimeout(() => onAnswer(sel), 560)
  }
  // Сразу, без отдельной печати: «Закончить ход» и вопросы сборки «Сказки» (их десятки подряд).
  const now = (id: string) => { if (done) return; setSel(id); setDone(true); window.setTimeout(() => onAnswer(id), nowDelay) }
  return { sel, done, choose, confirm, now }
}
