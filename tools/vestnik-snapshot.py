"""Снимок «Вестника Академии · спецвыпуск» (reference/lore/vestnik_ru.md) из страниц журнала.

Журнал — страницы «Вестник Академии · …» артефакта «Жизнь — книга правил и карты»: исходники Vest00.dc.html, Vest01…
(выгрузку HTML сначала распаковывает tools/unbundle.py с приставкой Vest). Затем:

    python3 -I tools/vestnik-snapshot.py <папка со страницами> > reference/lore/vestnik_ru.md

Разметка снимка (её читают src/ui/game/typeset.ts — статьи, и src/ui/game/vestnik.ts — полка «Вестник» в Бюро):
  «## раздел» — страница или статья журнала по порядку; «## <культура>» — статья, её набирает наборщик;
  «### …» — подзаголовок, «> …» — вводка, «#### …» — заголовок внутри, абзацы, списки «- » и «1. »,
  «[илл. vestnik/КОД — подпись]», «*…*» — подпись редакции.
Страницы «письмом …» в снимке — одной строкой «## Письмом сардов»: игра набирает их сама из статьи.

Картинки журнала лежат в public/art/vestnik: V00 — обложка (фронтиспис), V01 — карта родин, F1…F8 — семейные снимки
таблиц, E1…E8 — гравюры таблиц, по порядку таблиц: Сарды, Эшвины, Карвенцы, Олейцы озёрные, Олейцы речные, Тамирцы,
Хаддры, Веллийцы. Исходники — архивы Августа E (гравюры) и F (снимки) от 10.12.
"""
import os, re, sys
from html.parser import HTMLParser

VOID = {'img', 'br', 'hr', 'input', 'meta', 'link', 'source'}
TITLE = '# Вестник Академии · спецвыпуск «Народы Обитаемых земель» (г. Счёта 262)'
SOURCE = ('Снимок страниц журнала из артефакта «Жизнь — книга правил и карты» (выгрузка 10.12.2026), собран '
          'tools/vestnik-snapshot.py. Порядок — как в журнале. Разметка — в описании инструмента; статьи письмами '
          'культур набирает игра (src/ui/game/typeset.ts) и tools/vestnik-scripts.ts.')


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
    if isinstance(n, str): return n
    if n.tag == 'br': return br
    if n.tag in ('style', 'script', 'svg'): return ''
    inner = ''.join(text(k, br) for k in n.kids)
    if n.tag in ('b', 'strong') and inner.strip(): return '**' + inner.strip() + '**'
    if n.tag in ('i', 'em') and inner.strip(): return '*' + inner.strip() + '*'
    return inner


def clean(s): return re.sub(r'[ \t]+', ' ', re.sub(r'\s*\n\s*', '\n', s)).strip()


def own_text(n):
    """Текст узла без вложенного <small> (у заголовка .tt подзаголовок — в <small>)."""
    return clean(''.join(text(k) for k in n.kids if not (isinstance(k, Node) and k.tag == 'small')))


def ill(code, cap): return '[илл. vestnik/%s%s]' % (code, ' — ' + cap if cap else '')


def cap_of(img):
    """Подпись под картинкой — следующий за ней .cap."""
    n = img
    while n.parent is not None:
        sib = n.parent.kids
        for k in sib[sib.index(n) + 1:]:
            if isinstance(k, Node) and 'cap' in k.cls: return clean(text(k))
        if any(isinstance(k, Node) and k is not n for k in sib): return ''
        n = n.parent
    return ''


def heading(tt):
    small = tt.first(lambda x: x.tag == 'small')
    return own_text(tt), clean(text(small)) if small is not None else ''


def page_lines(root, state):
    bd = root.first(lambda x: 'bd' in x.cls)
    if bd is None: return []
    rub = bd.first(lambda x: 'rub' in x.cls)
    rub = clean(text(rub)) if rub is not None else ''
    tt = bd.first(lambda x: 'tt' in x.cls)
    out = []
    if not rub:  # обложка
        big = [clean(text(d)) for d in bd.find_all(lambda x: x.tag == 'div' and not any(isinstance(k, Node) for k in x.kids) and clean(text(x)))]
        img = bd.first(lambda x: x.tag == 'img')
        out += ['## Обложка', '', '### ' + big[1], '', '> ' + big[2], '', ill('V00', cap_of(img)), '']
        return out
    if rub == 'ОТ РЕДАКЦИИ':
        title, _ = heading(tt)
        out += ['## От редакции', '', '### ' + title, '']
        ed = bd.first(lambda x: 'ed' in x.cls)
        out += [l for p in ed.find_all(lambda x: x.tag == 'p') for l in (clean(text(p)), '')]
        sig = ed.first(lambda x: 'sig' in x.cls)
        if sig is not None: out += ['*' + clean(text(sig)) + '*', '']
        # Выходные данные — последний блок с <br>.
        imprint = [d for d in bd.find_all(lambda x: x.tag == 'div' and x.first(lambda y: y.tag == 'br') is not None)]
        if imprint:
            lines = [l for l in clean(text(imprint[-1], '\n')).split('\n') if l]
            out += ['#### Выходные данные', ''] + ['- ' + l for l in lines] + ['']
        return out
    if 'КАРТА' in rub:
        title, sub = heading(tt)
        img = bd.first(lambda x: x.tag == 'img')
        out += ['## ' + title, '', '### ' + sub, '', ill('V01', cap_of(img)), '']
        ed = bd.first(lambda x: 'ed' in x.cls)
        r = ed.first(lambda x: 'rub' in x.cls)
        out += ['#### ' + clean(text(r)).capitalize(), '']
        out += [l for p in ed.find_all(lambda x: x.tag == 'p') for l in (clean(text(p)), '')]
        lg = bd.first(lambda x: 'legend' in x.cls)
        r = lg.first(lambda x: 'rub' in x.cls)
        out += ['#### ' + clean(text(r)).capitalize(), '']
        for row in [k for k in lg.kids if isinstance(k, Node) and k is not r]:
            spans = [k for k in row.kids if isinstance(k, Node)]
            out.append('- ' + clean(text(spans[-1])))
        return out + ['']
    if 'ПИСЬМОМ' in rub:
        _, sub = heading(tt)
        if 'окончание' in sub: return []
        return ['## ' + sub.replace('та же статья ', '').capitalize(), '']
    if rub.startswith('ТАБЛИЦА'):
        state['table'] += 1
        n = state['table']
        imgs = list(bd.find_all(lambda x: x.tag == 'img'))
        out += ['## ' + rub.split(' · ', 1)[0].replace('ТАБЛИЦА', 'Таблица') + ' · ' + rub.split(' · ', 1)[1].capitalize(), '']
        out += [ill('F%d' % n, cap_of(imgs[0])), '', ill('E%d' % n, cap_of(imgs[1])), '']
        lg = bd.first(lambda x: 'legend' in x.cls)
        r = lg.first(lambda x: 'rub' in x.cls)
        out += ['#### ' + clean(text(r)).capitalize(), '']
        out += ['%d. %s' % (i + 1, clean(text(li))) for i, li in enumerate(lg.find_all(lambda x: x.tag == 'li'))]
        return out + ['']
    # Статья: «НАРОДЫ ОБИТАЕМЫХ ЗЕМЕЛЬ · I».
    culture, sub = heading(tt)
    out += ['## ' + culture, '', '### ' + sub, '']
    lead = bd.first(lambda x: 'lead' in x.cls)
    if lead is not None: out += ['> ' + clean(text(lead)), '']
    cols = bd.first(lambda x: 'cols' in x.cls)
    for k in cols.kids:
        if not isinstance(k, Node): continue
        if k.tag == 'h4': out += ['#### ' + clean(text(k)), '']
        elif k.tag == 'p': out += [clean(text(k)), '']
    return out


def convert(folder):
    out = [TITLE, '', SOURCE, '']
    files = sorted(f for f in os.listdir(folder) if re.match(r'Vest\d+\.dc\.html$', f))
    if not files: sys.exit('в папке нет страниц Vest00.dc.html…')
    state = {'table': 0}
    for f in files:
        t = Tree()
        t.feed(open(os.path.join(folder, f), encoding='utf-8').read())
        out += page_lines(t.root, state)
    if state['table'] != 8: sys.exit('таблиц %d, а гравюр восемь' % state['table'])
    return out


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    sys.stdout.write(re.sub(r'\n{3,}', '\n\n', '\n'.join(convert(sys.argv[1]))).rstrip() + '\n')
