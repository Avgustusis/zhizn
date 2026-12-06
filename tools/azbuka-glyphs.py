"""
Знаки «Азбуки семи письменностей» для экрана (этап 5г-5, паспорт): линии каждой буквы каждого письма — из векторного
PDF reference/interface/print/Азбука_семи_письменностей_A4.pdf, в единицах генератора «Азбуки» (знак — около единицы).

Запуск (нужен poppler: pdftocairo, pdftotext):  python3 tools/azbuka-glyphs.py
Выход: src/data/scripts.json — { культура: { ink: цвет, glyphs: { буква: [ { d, f?, w? } ] } } };
d — путь (M L C Z), f — заливка, w — толщина линии в единицах знака, c — концы линии (b — срезанные, s — квадратные; иначе круглые).
"""
import json, os, re, subprocess, sys, tempfile
from collections import Counter
from xml.etree import ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF = os.path.join(ROOT, 'reference/interface/print/Азбука_семи_письменностей_A4.pdf')
OUT = os.path.join(ROOT, 'src/data/scripts.json')
PAGES = {2: 'Карвенцы', 3: 'Олейцы', 4: 'Сарды', 5: 'Веллийцы', 6: 'Тамирцы', 7: 'Хаддры', 8: 'Эшвины'}
LETTERS = set('абвгдеёжзийклмнопрстуфхцчшщъыьэюя')
num = re.compile(r'[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?')
TMP = tempfile.mkdtemp()

def path_points(d):
    """Точки пути (для рамки): конечные и опорные точки команд M L C Q H V Z (абсолютные и относительные)."""
    toks = re.findall(r'[MLCQHVZAmlcqhvza]|' + num.pattern, d)
    pts, i, cmd, cx, cy, sx, sy = [], 0, None, 0.0, 0.0, 0.0, 0.0
    def take(n):
        nonlocal i
        v = [float(t) for t in toks[i:i + n]]
        i += n
        return v
    while i < len(toks):
        t = toks[i]
        if re.match(r'[A-Za-z]', t):
            cmd = t; i += 1
            if cmd in 'Zz': cx, cy = sx, sy; continue
        rel = cmd.islower(); c = cmd.upper()
        if c == 'M' or c == 'L':
            x, y = take(2)
            if rel: x += cx; y += cy
            cx, cy = x, y
            if c == 'M': sx, sy = x, y; cmd = 'l' if rel else 'L'
            pts.append((x, y))
        elif c == 'H':
            x, = take(1); cx = x + (cx if rel else 0); pts.append((cx, cy))
        elif c == 'V':
            y, = take(1); cy = y + (cy if rel else 0); pts.append((cx, cy))
        elif c == 'C':
            v = take(6)
            if rel: v = [v[k] + (cx if k % 2 == 0 else cy) for k in range(6)]
            pts += [(v[0], v[1]), (v[2], v[3]), (v[4], v[5])]; cx, cy = v[4], v[5]
        elif c == 'Q':
            v = take(4)
            if rel: v = [v[k] + (cx if k % 2 == 0 else cy) for k in range(4)]
            pts += [(v[0], v[1]), (v[2], v[3])]; cx, cy = v[2], v[3]
        elif c == 'A':
            v = take(7)
            x, y = v[5], v[6]
            if rel: x += cx; y += cy
            pts.append((x, y)); cx, cy = x, y
        else:
            i += 1
    return pts


def matrix(tr):
    if not tr: return None
    m = re.match(r'matrix\(([^)]*)\)', tr)
    if not m: raise ValueError(tr)
    return [float(x) for x in re.split(r'[ ,]+', m.group(1).strip())]


def apply(mt, p):
    if not mt: return p
    a, b, c, d, e, f = mt
    return (a * p[0] + c * p[1] + e, b * p[0] + d * p[1] + f)


def color(el):
    st = el.get('style', '')
    f = el.get('fill') or (re.search(r'fill:([^;]+)', st).group(1) if 'fill:' in st else None)
    s = el.get('stroke') or (re.search(r'stroke:([^;]+)', st).group(1) if 'stroke:' in st else None)
    w = el.get('stroke-width') or (re.search(r'stroke-width:([^;]+)', st).group(1) if 'stroke-width:' in st else None)
    return f, s, w


def rgb(v):
    if not v or v == 'none': return v
    m = re.match(r'rgb\(([\d.]+)%,\s*([\d.]+)%,\s*([\d.]+)%\)', v)
    if not m: return v
    return '#%02x%02x%02x' % tuple(round(float(x) * 2.55) for x in m.groups())


def labels(page):
    """Подписи букв под клетками: pdftotext -bbox даёт слова с рамками."""
    out = subprocess.run(['pdftotext', '-f', str(page), '-l', str(page), '-bbox', PDF, '-'], capture_output=True, text=True).stdout
    res = []
    for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>', out):
        w = m.group(5)
        x0, y0, x1, y1 = map(float, m.groups()[:4])
        res.append((w, (x0 + x1) / 2, (y0 + y1) / 2))
    return res


def page_glyphs(page):
    svg = os.path.join(TMP, f'p{page}.svg')
    subprocess.run(['pdftocairo', '-svg', '-f', str(page), '-l', str(page), PDF, svg], check=True)
    tree = ET.parse(svg)
    root = tree.getroot()
    paths = []
    # Пути верхнего уровня (не в defs): у cairo они иногда в <g> с clip-path — обходим всё дерево, кроме defs.
    def walk(el, mt=None):
        tag = el.tag.split('}')[1]
        if tag == 'defs': return
        m2 = matrix(el.get('transform'))
        if m2 and mt:
            a, b, c, d, e, f = mt; A, B, C, D, E, F = m2
            m2 = [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f]
        cur = m2 or mt
        if tag == 'path':
            f, s, w = color(el)
            pts = [apply(cur, p) for p in path_points(el.get('d', ''))]
            if pts: paths.append({'d': el.get('d'), 'fill': rgb(f), 'stroke': rgb(s), 'sw': w, 'mt': cur, 'pts': pts, 'rule': el.get('fill-rule'), 'cap': el.get('stroke-linecap'), 'join': el.get('stroke-linejoin')})
        for ch in el: walk(ch, cur)
    walk(root)
    return paths


def bbox(pts):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def extract(page):
    paths = page_glyphs(page)
    # Клетки таблиц: белая заливка со светлой рамкой.
    cells = [bbox(p['pts']) for p in paths if p['fill'] == '#ffffff' and p['stroke'] and p['stroke'] not in ('none',)]
    labs = labels(page)
    # Цвет письма: самый частый цвет обводки среди толстых линий.
    from collections import Counter
    skip = {'#d8d2c4', '#ffffff', '#1e1e24', '#fbf8f1', None, 'none'}
    cnt = Counter(p['stroke'] for p in paths if p['stroke'] not in skip)
    cnt.update(p['fill'] for p in paths if p['fill'] not in skip)
    ink = cnt.most_common(1)[0][0]
    glyphs = {}
    size = None
    for (x0, y0, x1, y1) in cells:
        lab = [l for l in labs if x0 <= l[1] <= x1 and y0 <= l[2] <= y1]
        # Клетка таблицы знаков — ровно одна подпись, и это буква (у клеток-примеров подписи длиннее).
        if len(lab) != 1 or lab[0][0] not in LETTERS: continue
        letter = lab[0][0]
        ly = lab[0][2]
        inside = []
        for p in paths:
            if p['fill'] == '#ffffff': continue
            ink_like = (p['stroke'] == ink) or (p['fill'] == ink)
            if not ink_like: continue
            bx0, by0, bx1, by1 = bbox(p['pts'])
            cxp, cyp = (bx0 + bx1) / 2, (by0 + by1) / 2
            if x0 <= cxp <= x1 and y0 <= cyp <= ly - 3: inside.append(p)
        if not inside: continue
        size = size or (x1 - x0, y1 - y0)
        if letter in glyphs: raise ValueError(f'две клетки для «{letter}»')
        allpts = [apply(None, q) for p in inside for q in p['pts']]
        ink_box = bbox(allpts)
        glyphs[letter] = {'cell': [round(x0, 2), round(y0, 2), round(x1 - x0, 2), round(y1 - y0, 2)], 'ink': [round(v, 3) for v in ink_box], 'paths': []}
        for p in inside:
            q = {k: p[k] for k in ('d', 'fill', 'stroke', 'sw', 'mt', 'rule', 'cap', 'join') if p[k] not in (None,)}
            q['box'] = [round(v, 3) for v in bbox(p['pts'])]
            glyphs[letter]['paths'].append(q)
    return ink, glyphs


def tokens(d): return re.findall(r'[A-Za-z]|' + num.pattern, d)

def transform_d(d, f):
    """Применить f(x, y) к точкам пути из абсолютных команд M L C Z (так пишет cairo)."""
    out, t, i, cmd = [], tokens(d), 0, None
    while i < len(t):
        if re.match(r'[A-Za-z]', t[i]): cmd = t[i]; out.append(cmd); i += 1; continue
        if cmd in ('M', 'L'):
            x, y = f(float(t[i]), float(t[i + 1])); out += [x, y]; i += 2
        elif cmd == 'C':
            for _ in range(3):
                x, y = f(float(t[i]), float(t[i + 1])); out += [x, y]; i += 2
        else:
            raise ValueError(cmd)
    s = ''
    for v in out:
        if isinstance(v, str): s += v
        else: s += (' ' if s and not s[-1].isalpha() else '') + fmt(v)
    return s


def fmt(v):
    """Число в две цифры после запятой, без лишних нулей: 0.5, -0.12, 1."""
    s = ('%.2f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def unitize(ink, glyphs):
    """Пути знака — в единицах генератора: исходные координаты пути; пути без матрицы — через обратную матрицу соседа."""
    out = {}
    for ch, g in glyphs.items():
        main = next((p['mt'] for p in g['paths'] if p.get('mt')), None)
        a, b, c, d0, e, f = main
        res = []
        for p in g['paths']:
            mt = p.get('mt')
            if mt:
                dx, dy = (mt[4] - e) / a, (mt[5] - f) / a
                d2 = transform_d(p['d'], lambda x, y, dx=dx, dy=dy: (x + dx, y + dy))
                sw = float(p['sw']) if p.get('sw') else None
            else:
                d2 = transform_d(p['d'], lambda x, y: ((x - e) / a, (y - f) / a))
                sw = float(p['sw']) / a if p.get('sw') else None
            q = {'d': d2}
            if p.get('fill') and p['fill'] != 'none': q['f'] = 1
            if p.get('stroke') and p['stroke'] != 'none' and sw:
                q['w'] = round(sw, 3)
                # Концы линий: круглые — по умолчанию; b — срезанные, s — квадратные (черта Сардов: соседние сливаются).
                if p.get('cap') == 'butt': q['c'] = 'b'
                elif p.get('cap') == 'square': q['c'] = 's'
            res.append(q)
        out[ch] = res
    return out


if __name__ == '__main__':
    res = {}
    for page, name in PAGES.items():
        ink, g = extract(page)
        missing = LETTERS - set(g)
        if missing: raise SystemExit(f'{name}: нет знаков {sorted(missing)}')
        res[name] = {'ink': ink, 'glyphs': unitize(ink, g)}
        print(name, ink, len(g), file=sys.stderr)
    json.dump(res, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(OUT, os.path.getsize(OUT), 'байт', file=sys.stderr)
