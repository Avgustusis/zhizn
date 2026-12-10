"""Снимок «Письма Предшественника» (reference/lore/letter_ru.md) из листов книги правил.

Книга правил — дизайн-артефакт «Жизнь — книга правил и карты» (ссылка в reference/PACKAGE_README.md), листы
project/Book00.dc.html … Book33.dc.html (с 10a, 10b, 15a, 17a). Листы скачиваются read_file с paths в одну папку, затем:

    python3 -I tools/book-letter.py <папка с листами> > reference/lore/letter_ru.md

Выгрузку HTML («<…> - Книга правил.html») сначала распаковывает tools/unbundle.py в ту же разметку листов. У картинок
выгрузки вместо имён файлов uuid: код иллюстрации берётся по подписи из прежнего снимка, новые подписи — из NEW.

Выход — та же разметка, что у выгрузки Claude Docs, которую читает src/ui/game/letter.ts: «# часть», «## глава»,
абзацы, списки, цитаты под грифом «> …», таблицы, «[илл. КОД — подпись]», «*[На полях, от руки:] …*».

Поверх книги — решения Августа для игры (docs/DECISIONS.md, 06.12.2026):
  • у каждой расы в Письме 2 — свой портрет [илл. R01…R07] (в книге вместо них таблица «Вестника Академии»);
  • в Письме 3 после абзаца об «Азбуке» — образцы письма семи культур [илл. <Культура> · образец письма], каждый
    ведёт на свою страницу «Азбуки» (с 10.12 в книге нет списка культур: обряды и имена ушли в «Вестник Академии»).
Фраза о Совете («начиная с кресла Инспектора переписи») с 10.12 есть в самой книге — заменять больше нечего.
Если книга поменяет эти места, инструмент остановится и скажет, что именно не нашлось.
"""
import os, re, sys
from html.parser import HTMLParser

TITLE = '# Жизнь — Книга правил: Письмо Предшественника'
SOURCE = ('Снимок листов книги правил (RU) из артефакта «Жизнь — книга правил и карты», собран tools/book-letter.py. '
          'Поверх книги — решения Августа для игры: портреты рас, образцы письма культур (docs/DECISIONS.md, 06.12 и 10.12.2026).')
RACES = ['Лирены', 'Тальвы', 'Сэйны', 'Ванэи', 'Кессы', 'Ориды', 'Аэлы']
CULTURES = ['Карвенцы', 'Олейцы', 'Сарды', 'Веллийцы', 'Тамирцы', 'Хаддры', 'Эшвины']
COUNCIL = 'войти в Совет можно начиная с кресла Инспектора переписи'
AZBUKA = 'Семь культур — это семь письменностей'
VOID = {'img', 'br', 'hr', 'input', 'meta', 'link', 'source'}
SNAPSHOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'reference', 'lore', 'letter_ru.md')
# Иллюстрации, которых не было в прежнем снимке: подпись → код в public/art/lore.
NEW = {'рынок в Кхараде': 'L09'}
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')


def known_codes():
    """Подпись → код по прежнему снимку (картинка без подписи — по порядку)."""
    caps, bare = dict(NEW), []
    if os.path.exists(SNAPSHOT):
        for code, cap in re.findall(r'&#91;илл\. ([A-Z][A-Za-z0-9_]*)(?: — ([^\n]*?))?\\\]', open(SNAPSHOT, encoding='utf-8').read()):
            cap = cap.split(' · экран: ')[0].replace('\\[', '[').replace('\\]', ']')
            if cap: caps.setdefault(cap, code)
            else: bare.append(code)
    return caps, bare


CAPS, BARE = known_codes()


def code_of(src, cap=''):
    code = os.path.splitext(os.path.basename(src))[0]
    if not UUID.match(code): return code
    key = cap.split(' · экран: ')[0]
    if key: 
        if key not in CAPS: sys.exit('новая иллюстрация «%s»: добавь её код в NEW' % key)
        return CAPS[key]
    if not BARE: sys.exit('картинка без подписи, кода для неё нет')
    return BARE.pop(0)


def pages(folder, prefix='Book'):
    out = []
    for i in range(60):
        for suf in ['', 'a', 'b', 'c']:
            f = '%s%02d%s.dc.html' % (prefix, i, suf)
            if os.path.exists(os.path.join(folder, f)): out.append(f)
    return out


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent, self.kids = tag, dict(attrs), parent, []

    @property
    def cls(self): return (self.attrs.get('class') or '').split()

    def find_all(self, pred):
        for k in self.kids:
            if isinstance(k, Node):
                if pred(k): yield k
                yield from k.find_all(pred)

    def first(self, pred): return next(self.find_all(pred), None)


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = self.cur = Node('root', [], None)

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.cur)
        self.cur.kids.append(n)
        if tag not in VOID: self.cur = n

    def handle_startendtag(self, tag, attrs): self.cur.kids.append(Node(tag, attrs, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not None and n.tag != tag: n = n.parent
        if n is not None and n.parent is not None: self.cur = n.parent

    def handle_data(self, d): self.cur.kids.append(d)


def text(n, br=' '):
    """Текст узла: <b> → **…**, <i> → *…*, вымаранное (.rd) → ■ по ширине (0.62em на знак), <br> → br."""
    if isinstance(n, str): return n
    if n.tag == 'br': return br
    if n.tag == 'span' and 'rd' in n.cls:
        m = re.search(r'width:([\d.]+)em', n.attrs.get('style', ''))
        return '■' * max(1, round(float(m.group(1)) / 0.62)) if m else '■'
    inner = ''.join(text(k, br) for k in n.kids)
    if n.tag in ('b', 'strong') and inner.strip(): return '**' + inner.strip() + '**'
    if n.tag in ('i', 'em') and inner.strip(): return '*' + inner.strip() + '*'
    return inner


def clean(s): return re.sub(r'\s+', ' ', s).strip()


def esc(s): return s.replace('[', '\\[').replace(']', '\\]')


def ill(code, caption=''):
    return '&#91;илл. %s%s\\]' % (code, (' — ' + esc(caption)) if caption else '')


def figure(n):
    slot = n.first(lambda x: 'slot' in x.cls)
    if slot is not None:
        parts = [clean(text(k)) for k in slot.kids if isinstance(k, Node)]
        return ['&#91;' + esc(' · '.join(p.replace('**', '') for p in parts if p)) + '\\]']
    phs = list(n.find_all(lambda x: 'ph' in x.cls)) or [n]
    caps = [clean(text(c)) for c in n.find_all(lambda x: 'fcap' in x.cls)]
    out = []
    for i, ph in enumerate(phs):
        img = ph.first(lambda x: x.tag == 'img')
        if img is None: continue
        cap = caps[i] if i < len(caps) else (caps[-1] if caps else '')
        code = code_of(img.attrs['src'], cap)
        osd = ph.first(lambda x: 'osd' in x.cls)
        if osd is not None: cap += ' · экран: ' + clean(text(osd, ' / '))
        out.append(ill(code, cap))
    return out


def quote(n):
    lines = ['> **ОСОБО СЕКРЕТНО · Только для Совета управления · Гриф «За Ледником»**']
    for p in (k for k in n.kids if isinstance(k, Node) and k.tag == 'p'):
        lines += ['>', '> ' + esc(clean(text(p)))]
    w = n.first(lambda x: 'sqw' in x.cls)
    if w is not None: lines += ['>', '> ' + esc(clean(text(w)))]
    return lines


def table(n):
    rows = [[esc(clean(text(c))).replace('|', '/') for c in tr.kids if isinstance(c, Node) and c.tag in ('td', 'th')]
            for tr in n.find_all(lambda x: x.tag == 'tr')]
    rows = [r for r in rows if r]
    if not rows: return []
    w = max(len(r) for r in rows)
    rows = [r + [''] * (w - len(r)) for r in rows]
    return ['| ' + ' | '.join(rows[0]) + ' |', '| ' + ' | '.join(['---'] * w) + ' |'] + ['| ' + ' | '.join(r) + ' |' for r in rows[1:]]


def blocks(bd):
    res = []
    for k in bd.kids:
        if not isinstance(k, Node):
            if k.strip(): res.append(('p', [esc(clean(k))]))
            continue
        c = k.cls
        if 'h2' in c:
            n, t = k.first(lambda x: 'h2n' in x.cls), k.first(lambda x: 'h2t' in x.cls)
            res.append(('h2', [clean(text(n)) if n else '', clean(text(t)) if t else '']))
        elif 'h2n' in c:
            res.append(('part', [clean(text(k)).replace(' · ', '. ')]))
        elif k.tag == 'p':
            s = clean(text(k))
            if 'lead' in c and not s.startswith('**'): s = '**' + s + '**'
            res.append(('p', [esc(s)]))
        elif k.tag in ('ol', 'ul'):
            items = [esc(clean(text(li))) for li in k.kids if isinstance(li, Node) and li.tag == 'li']
            start = int(k.attrs.get('start') or 1)
            res.append(('list', [('%d. ' % (start + i) if k.tag == 'ol' else '- ') + it for i, it in enumerate(items)]))
        elif 'note' in c:
            res.append(('note', ['*\\[На полях, от руки:\\] ' + esc(clean(text(k))) + '*']))
        elif 'sq' in c:
            res.append(('quote', quote(k)))
        elif 'fig' in c:
            res.append(('fig', figure(k)))
        elif 'tbl' in c or k.tag == 'table' or k.first(lambda x: x.tag == 'table') is not None:
            res.append(('table', table(k)))
        elif 'prh' in c:
            res.append(('p', ['&#91;' + esc(clean(text(k))) + '\\]']))
        else:
            ps = list(k.find_all(lambda x: x.tag == 'p'))
            if ps: res += [('p', [esc(clean(text(p)))]) for p in ps]
            elif clean(text(k)): res.append(('p', [esc(clean(text(k)))]))
    return res


def convert(folder):
    out = [TITLE, '', SOURCE, '']
    cover = None
    for f in pages(folder):
        t = Tree()
        t.feed(open(os.path.join(folder, f), encoding='utf-8').read())
        bd = t.root.first(lambda x: 'bd' in x.cls)
        if bd is None:
            img = t.root.first(lambda x: x.tag == 'img')
            if img is not None: cover = ill(code_of(img.attrs['src']))
            continue
        for kind, lines in blocks(bd):
            if kind == 'part': out += ['# ' + lines[0], '']
            elif kind == 'h2':
                n, title = lines
                out += [('# %s. %s' if n.startswith('Часть') else '## %s. %s') % (n, title), '']
            else: out += lines + ['']
    # Абзац, перешедший на следующий лист, начинается со строчной буквы: склеить с концом предыдущего.
    for i in range(len(out) - 1, 1, -1):
        if re.match(r'[а-яё]', out[i]) and out[i - 1] == '' and re.match(r'[А-ЯЁа-яё«(—]', out[i - 2] or ''):
            out[i - 2] += ' ' + out[i]
            del out[i - 1:i + 1]
    # Обложка — в конце вступления, перед первым письмом.
    if cover:
        i = next(i for i, l in enumerate(out) if l.startswith('## Письмо 1.'))
        out[i:i] = [cover, '']
    return out


def game_edits(out):
    """Решения Августа поверх книги; каждое место должно найтись ровно один раз."""
    def mark(names, label):
        for k, name in enumerate(names):
            hits = [i for i, l in enumerate(out) if l.startswith('- **%s**' % name)]
            if len(hits) != 1: sys.exit('не нашёлся пункт списка «%s» (%d)' % (name, len(hits)))
            out[hits[0]] += ' \\[илл. %s\\]' % label(k, name)
    mark(RACES, lambda k, _: 'R%02d · гравюра' % (k + 1))
    # Образцы письма — после абзаца об «Азбуке», по одному на культуру.
    hits = [i for i, l in enumerate(out) if l.startswith(AZBUKA)]
    if len(hits) != 1: sys.exit('не нашёлся абзац об «Азбуке» (%d)' % len(hits))
    out[hits[0] + 1:hits[0] + 1] = [''] + ['- **%s** \\[илл. %s · образец письма\\]' % (c, c) for c in CULTURES]
    if sum(COUNCIL in l for l in out) != 1: sys.exit('не нашлась фраза о Совете')
    return out


if __name__ == '__main__':
    lines = game_edits(convert(sys.argv[1]))
    sys.stdout.write(re.sub(r'\n{3,}', '\n\n', '\n'.join(lines)).rstrip() + '\n')
